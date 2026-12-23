import { serviceFuelPrice } from '@/modules/fuel-price/fuel-price.module'
import {
  PROVINCE_NAMES,
  type FuelGrade,
  type OilSnapshot,
  type ProvincePrice,
  type Trend,
  type TrendDirection,
} from './types'

export const SOURCE_URL = 'http://www.qiyoujiage.com/'
const CACHE_TTL_MS = 10 * 60 * 1000
const REGION_TIMEOUT_MS = 10_000

type SixtyItem = {
  name?: unknown
  price?: unknown
  price_desc?: unknown
}

type SixtyTrend = {
  next_adjustment_date?: unknown
  direction?: unknown
  change_ton?: unknown
  change_liter_min?: unknown
  change_liter_max?: unknown
  description?: unknown
}

type SixtyData = {
  region?: unknown
  trend?: SixtyTrend | null
  items?: SixtyItem[]
  link?: unknown
  updated?: unknown
  updated_at?: unknown
}

type SixtyEnvelope = {
  code?: number
  message?: string
  data?: SixtyData | null
}

type FakeCtx = {
  state: { encoding: string }
  request: { url: URL }
  response: { body?: unknown }
}

type CacheEntry = {
  data: OilSnapshot
  fetchedAtMs: number
}

type OilGlobal = typeof globalThis & {
  __oilSnapshotCache?: CacheEntry
}

const toNumber = (value: unknown): number => {
  const numeric = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(numeric) ? numeric : Number.NaN
}

const pad2 = (value: number) => String(value).padStart(2, '0')

function shanghaiParts(now: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)

  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0)

  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour'),
    minute: read('minute'),
  }
}

function formatShanghaiLabel(date: Date): string {
  const parts = shanghaiParts(date)
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)} ${pad2(parts.hour)}:${pad2(parts.minute)}`
}

function resolveAdjustmentISO(month: number, day: number, hour: number, now: Date): string {
  const current = shanghaiParts(now)
  const build = (year: number) => {
    const extraDay = hour === 24 ? 1 : 0
    return new Date(
      Date.UTC(year, month - 1, day + extraDay, hour % 24, 0, 0) - 8 * 60 * 60 * 1000,
    )
  }

  let candidate = build(current.year)
  if (candidate.getTime() <= now.getTime()) {
    candidate = build(current.year + 1)
  }
  return candidate.toISOString()
}

function parseSixtyTrend(raw: SixtyTrend | null | undefined, now: Date): Trend | null {
  if (!raw) return null

  const dateMatch = String(raw.next_adjustment_date ?? '').match(
    /(\d{1,2})\s*月\s*(\d{1,2})\s*日\s*(\d{1,2})\s*时/,
  )
  if (!dateMatch) return null

  const month = Number(dateMatch[1])
  const day = Number(dateMatch[2])
  const hour = Number(dateMatch[3])
  if (!month || month > 12 || !day || day > 31 || Number.isNaN(hour)) return null

  const directionText = String(raw.direction ?? '')
  const direction: TrendDirection =
    directionText === '上调' ? 'up' : directionText === '下调' ? 'down' : 'flat'

  const literA = Math.max(0, toNumber(raw.change_liter_min) || 0)
  const literB = Math.max(0, toNumber(raw.change_liter_max) || 0)
  const literMin = Math.min(literA, literB)
  const literMax = Math.max(literA, literB)

  return {
    nextLabel: `${month}月${day}日 ${hour === 24 ? '24:00' : `${pad2(hour)}:00`}`,
    nextISO: resolveAdjustmentISO(month, day, hour, now),
    direction,
    directionLabel: direction === 'up' ? '上调' : direction === 'down' ? '下调' : '搁浅',
    changePerTon: direction === 'flat' ? 0 : Math.abs(toNumber(raw.change_ton) || 0),
    literMin: direction === 'flat' ? 0 : literMin,
    literMax: direction === 'flat' ? 0 : literMax,
    raw: String(raw.description ?? ''),
  }
}

function mapItems(items: SixtyItem[] | undefined): Record<FuelGrade, number> | null {
  if (!items?.length) return null

  const prices: Partial<Record<FuelGrade, number>> = {}
  for (const item of items) {
    const name = String(item.name ?? '').replace(/\s+/g, '')
    const price = toNumber(item.price)
    if (!Number.isFinite(price) || price <= 0) continue

    if (name.includes('92')) prices['92'] = price
    else if (name.includes('95')) prices['95'] = price
    else if (name.includes('98')) prices['98'] = price
    else if (name.includes('0') || name.includes('柴油')) prices['0'] = price
  }

  if (
    prices['92'] === undefined ||
    prices['95'] === undefined ||
    prices['98'] === undefined ||
    prices['0'] === undefined
  ) {
    return null
  }

  return prices as Record<FuelGrade, number>
}

async function callSixty(region: string, force: boolean): Promise<SixtyData> {
  const url = new URL('http://60s.local/v2/fuel-price')
  url.searchParams.set('region', region)
  if (force) url.searchParams.set('force-update', '1')

  const ctx: FakeCtx = {
    state: { encoding: 'json' },
    request: { url },
    response: {},
  }

  const middleware = serviceFuelPrice.handle() as unknown as (
    ctx: FakeCtx,
    next: () => Promise<void>,
  ) => Promise<void>
  await middleware(ctx, async () => {})

  const envelope = ctx.response.body as SixtyEnvelope | undefined
  if (!envelope || envelope.code !== 200 || !envelope.data) {
    throw new Error(envelope?.message ?? '60s 返回异常')
  }
  return envelope.data
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} 抓取超时`)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      },
    )
  })
}

async function buildSnapshot(force: boolean): Promise<OilSnapshot> {
  const now = new Date()
  const results = new Map<string, SixtyData>()
  const retryNames: string[] = []

  await Promise.all(
    PROVINCE_NAMES.map(async (name) => {
      try {
        const data = await withTimeout(callSixty(name, force), REGION_TIMEOUT_MS, name)
        results.set(name, data)
      } catch {
        retryNames.push(name)
      }
    }),
  )

  for (const name of retryNames) {
    try {
      const data = await withTimeout(callSixty(name, force), REGION_TIMEOUT_MS, name)
      results.set(name, data)
    } catch {
      // 保持缺失，统一在下面报错
    }
  }

  const missing = PROVINCE_NAMES.filter((name) => !results.has(name))
  if (missing.length > 0) {
    throw new Error(`60s 油价抓取失败：${missing.join('、')}`)
  }

  const provinces: ProvincePrice[] = []
  let trend: Trend | null = null
  let latestTs = 0

  for (const name of PROVINCE_NAMES) {
    const data = results.get(name)
    if (!data) continue

    const prices = mapItems(data.items)
    if (!prices) throw new Error(`${name} 油价字段不完整`)
    provinces.push({ name, prices })

    if (!trend) trend = parseSixtyTrend(data.trend, now)
    const ts = toNumber(data.updated_at)
    if (Number.isFinite(ts) && ts > latestTs) latestTs = ts
  }

  const fetchedDate = new Date(latestTs > 0 ? latestTs : now.getTime())
  return {
    source: 'qiyoujiage.com',
    via: '60s',
    sourceUrl: SOURCE_URL,
    fetchedAt: fetchedDate.toISOString(),
    updatedLabel: formatShanghaiLabel(fetchedDate),
    trend,
    provinces,
  }
}

export async function getOilSnapshot(options?: { force?: boolean }): Promise<OilSnapshot> {
  const g = globalThis as OilGlobal
  const cached = g.__oilSnapshotCache
  const fresh = cached && Date.now() - cached.fetchedAtMs < CACHE_TTL_MS

  if (!options?.force && fresh) return cached.data

  try {
    const data = await buildSnapshot(Boolean(options?.force))
    g.__oilSnapshotCache = { data, fetchedAtMs: Date.now() }
    return data
  } catch (error) {
    if (cached) return { ...cached.data, stale: true }
    throw error
  }
}

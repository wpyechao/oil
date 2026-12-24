import { serviceFuelPrice } from '@/modules/fuel-price/fuel-price.module'
import { buildTrend } from '@/lib/trend'
import {
  PROVINCE_NAMES,
  type FuelGrade,
  type OilSnapshot,
  type ProvincePrice,
  type Trend,
} from './types'

export const SOURCE_URL = 'http://www.qiyoujiage.com/'
const CACHE_TTL_MS = 30 * 60 * 1000
const FAILURE_COOLDOWN_MS = 5 * 60 * 1000
const REGION_TIMEOUT_MS = 10_000

type SixtyItem = {
  name?: unknown
  price?: unknown
  price_desc?: unknown
}

type SixtyData = {
  region?: unknown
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

type RetailData = {
  source: 'qiyoujiage.com'
  via: '60s'
  sourceUrl: string
  fetchedAt: string
  updatedLabel: string
  provinces: ProvincePrice[]
}

type OilGlobal = typeof globalThis & {
  __oilRetailCache?: { data: RetailData; fetchedAtMs: number }
  __oilRetailFailedAtMs?: number
  __oilRetailInflight?: Promise<{ data: RetailData; stale: boolean }>
  __oilTrendCache?: { data: Trend; fetchedAtMs: number }
  __oilTrendFailedAtMs?: number
  __oilTrendInflight?: Promise<Trend | null>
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

async function callSixty(region: string): Promise<SixtyData> {
  const url = new URL('http://60s.local/v2/fuel-price')
  url.searchParams.set('region', region)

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

async function buildRetailSnapshot(): Promise<RetailData> {
  const now = new Date()
  const results = new Map<string, SixtyData>()
  const retryNames: string[] = []

  await Promise.all(
    PROVINCE_NAMES.map(async (name) => {
      try {
        const data = await withTimeout(callSixty(name), REGION_TIMEOUT_MS, name)
        results.set(name, data)
      } catch {
        retryNames.push(name)
      }
    }),
  )

  for (const name of retryNames) {
    try {
      const data = await withTimeout(callSixty(name), REGION_TIMEOUT_MS, name)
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
  let latestTs = 0

  for (const name of PROVINCE_NAMES) {
    const data = results.get(name)
    if (!data) continue

    const prices = mapItems(data.items)
    if (!prices) throw new Error(`${name} 油价字段不完整`)
    provinces.push({ name, prices })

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
    provinces,
  }
}

async function getRetailData(): Promise<{ data: RetailData; stale: boolean }> {
  const g = globalThis as OilGlobal
  const cached = g.__oilRetailCache
  if (cached && Date.now() - cached.fetchedAtMs < CACHE_TTL_MS) {
    return { data: cached.data, stale: false }
  }
  const failedAtMs = g.__oilRetailFailedAtMs
  if (failedAtMs && Date.now() - failedAtMs < FAILURE_COOLDOWN_MS) {
    if (cached) return { data: cached.data, stale: true }
    throw new Error('60s 油价抓取失败，稍后自动重试')
  }
  if (g.__oilRetailInflight) return g.__oilRetailInflight

  const task = (async () => {
    try {
      const data = await buildRetailSnapshot()
      g.__oilRetailCache = { data, fetchedAtMs: Date.now() }
      g.__oilRetailFailedAtMs = undefined
      return { data, stale: false }
    } catch (error) {
      g.__oilRetailFailedAtMs = Date.now()
      if (cached) return { data: cached.data, stale: true }
      throw error
    } finally {
      g.__oilRetailInflight = undefined
    }
  })()
  g.__oilRetailInflight = task
  return task
}

function staleTrend(cached: Trend | undefined): Trend | null {
  if (!cached) return null
  if (cached.status === 'official') return { ...cached, stale: true }
  return {
    ...cached,
    stale: true,
    confidence: Math.min(cached.confidence, 60),
  }
}

async function getTrendData(force: boolean): Promise<Trend | null> {
  const g = globalThis as OilGlobal
  const cached = g.__oilTrendCache
  if (!force && cached && Date.now() - cached.fetchedAtMs < CACHE_TTL_MS) {
    return cached.data
  }
  const failedAtMs = g.__oilTrendFailedAtMs
  if (!force && failedAtMs && Date.now() - failedAtMs < FAILURE_COOLDOWN_MS) {
    return staleTrend(cached?.data)
  }
  if (g.__oilTrendInflight) return g.__oilTrendInflight

  const task = (async () => {
    try {
      const trend = await buildTrend()
      if (!trend) throw new Error('调价预测暂不可用')
      g.__oilTrendCache = { data: trend, fetchedAtMs: Date.now() }
      g.__oilTrendFailedAtMs = undefined
      return trend
    } catch {
      g.__oilTrendFailedAtMs = Date.now()
      return staleTrend(cached?.data)
    } finally {
      g.__oilTrendInflight = undefined
    }
  })()
  g.__oilTrendInflight = task
  return task
}

export async function getOilSnapshot(options?: {
  force?: boolean
  forceTrend?: boolean
}): Promise<OilSnapshot> {
  const forceTrend = options?.forceTrend ?? options?.force ?? false
  const [retail, trend] = await Promise.all([getRetailData(), getTrendData(forceTrend)])
  return {
    ...retail.data,
    trend,
    stale: retail.stale || undefined,
  }
}

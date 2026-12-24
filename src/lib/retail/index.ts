import * as cheerio from 'cheerio'
import { REGIONS, type ProvinceName } from '../regions'
import { createSnapshot } from '../snapshot'
import { formatShanghaiDateTime } from '../window'
import type { FuelGrade, ProvincePrice } from '../types'

/**
 * 零售快照 module：直接抓 qiyoujiage.com 的 31 个省页并解析最高零售价。
 * 省页结构与价格解析沿用 vikiboss/60s 的 fuel-price 模块（MIT，见同目录 LICENSE-60s.txt）。
 */

export const SOURCE_URL = 'http://www.qiyoujiage.com/'
const REQUEST_TIMEOUT_MS = 10_000
const CACHE_TTL_MS = 30 * 60 * 1000
const FAILURE_COOLDOWN_MS = 5 * 60 * 1000

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

export type RetailData = {
  source: 'qiyoujiage.com'
  sourceUrl: string
  fetchedAt: string
  updatedLabel: string
  provinces: ProvincePrice[]
}

type RegionEntry = (typeof REGIONS)[number]

const GRADE_MARKS: { grade: FuelGrade; matches: (name: string) => boolean }[] = [
  { grade: '92', matches: (name) => name.includes('92') },
  { grade: '95', matches: (name) => name.includes('95') },
  { grade: '98', matches: (name) => name.includes('98') },
  { grade: '0', matches: (name) => name.includes('0') || name.includes('柴油') },
]

/** 解析一个省页的 `#youjia dl`：每个 dt/dd 对是一个标号与价格。 */
export function parseProvincePrices(html: string): Record<FuelGrade, number> | null {
  const $ = cheerio.load(html)
  const prices: Partial<Record<FuelGrade, number>> = {}

  $('#youjia dl').each((_, dl) => {
    const $dl = $(dl)
    const dts = $dl.find('dt')
    const dds = $dl.find('dd')

    dts.each((index, dt) => {
      const name = $(dt)
        .text()
        .trim()
        .replace(/^[^0-9]+/, '')
        .replace(/\s+/g, '')
      const price = Number.parseFloat($(dds[index]).text().trim())
      if (!Number.isFinite(price) || price <= 0) return
      const mark = GRADE_MARKS.find((item) => item.matches(name))
      if (mark && prices[mark.grade] === undefined) prices[mark.grade] = price
    })
  })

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

async function fetchProvinceHtml(region: RegionEntry): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(`${SOURCE_URL.replace(/\/$/, '')}${region.path}`, {
      headers: { 'User-Agent': USER_AGENT },
      signal: controller.signal,
      cache: 'no-store',
    })
    if (!response.ok) throw new Error(`${region.name} 抓取失败 HTTP ${response.status}`)
    return await response.text()
  } catch (error) {
    if (controller.signal.aborted) throw new Error(`${region.name} 抓取超时`)
    throw error
  } finally {
    clearTimeout(timer)
  }
}

async function fetchProvincePrices(region: RegionEntry): Promise<Record<FuelGrade, number>> {
  const prices = parseProvincePrices(await fetchProvinceHtml(region))
  if (!prices) throw new Error(`${region.name} 油价字段不完整`)
  return prices
}

async function fetchRetailSnapshot(): Promise<RetailData> {
  const pricesByName = new Map<ProvinceName, Record<FuelGrade, number>>()
  const retryRegions: RegionEntry[] = []

  await Promise.all(
    REGIONS.map(async (region) => {
      try {
        pricesByName.set(region.name, await fetchProvincePrices(region))
      } catch {
        retryRegions.push(region)
      }
    }),
  )

  for (const region of retryRegions) {
    try {
      pricesByName.set(region.name, await fetchProvincePrices(region))
    } catch {
      // 保持缺失，统一在下面报错
    }
  }

  const missing = REGIONS.filter((region) => !pricesByName.has(region.name))
  if (missing.length > 0) {
    throw new Error(`qiyoujiage 油价抓取失败：${missing.map((region) => region.name).join('、')}`)
  }

  const provinces: ProvincePrice[] = REGIONS.map((region) => ({
    name: region.name,
    prices: pricesByName.get(region.name)!,
  }))
  const fetchedDate = new Date()
  return {
    source: 'qiyoujiage.com',
    sourceUrl: SOURCE_URL,
    fetchedAt: fetchedDate.toISOString(),
    updatedLabel: formatShanghaiDateTime(fetchedDate),
    provinces,
  }
}

export const retailSnapshot = createSnapshot<RetailData>('retail', {
  ttlMs: CACHE_TTL_MS,
  cooldownMs: FAILURE_COOLDOWN_MS,
  load: fetchRetailSnapshot,
})

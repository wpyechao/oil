import * as cheerio from 'cheerio'
import { getShanghaiParts } from '../window'
import { createSnapshot } from '../snapshot'
import type { OfficialAnnouncement } from './facts'

const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36',
}
const REQUEST_TIMEOUT_MS = 10_000
const CACHE_TTL_MS = 10 * 60 * 1000
const FAILURE_COOLDOWN_MS = 5 * 60 * 1000

type OfficialItem = { date: string; title: string; url: string }

const DIRECTION: Record<string, number> = {
  上调: 1,
  上涨: 1,
  提高: 1,
  下调: -1,
  下跌: -1,
  下降: -1,
  降低: -1,
}

async function fetchText(url: string): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(url, { headers: UA, signal: controller.signal, cache: 'no-store' })
    if (!response.ok) throw new Error(`官方公告 HTTP ${response.status}`)
    return await response.text()
  } finally {
    clearTimeout(timer)
  }
}

function normalizeDate(text: string): string | null {
  const match = text.match(/(\d{4})[-年/](\d{1,2})[-月/](\d{1,2})/)
  if (!match) return null
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`
}

function signed(direction: string, amount: string): number {
  return (DIRECTION[direction] ?? 0) * Number(amount)
}

function parseOfficialText(text: string) {
  const compact = text.replace(/\s+/g, ' ')
  const controlledMechanism =
    compact.match(
      /每吨(?:分别)?应(?:分别)?(上调|上涨|提高|下调|下跌|下降|降低)(\d+)元[、和](\d+)元/,
    ) ||
    compact.match(/每吨分别应(上调|上涨|提高|下调|下跌|下降|降低)(\d+)元[、和](\d+)元/)
  const controlledActual = compact.match(
    /调控后实际(?:分别)?(上调|上涨|提高|下调|下跌|下降|降低)(\d+)元[、和](\d+)元/,
  )
  const normal = compact.match(
    /每吨(?:分别|均)?(上调|上涨|提高|下调|下跌|下降|降低)(\d+)元(?:[、和](\d+)元)?/,
  )

  if (/不作调整/.test(compact) && !controlledMechanism && !controlledActual) {
    return {
      kind: 'flat' as const,
      mechanismGasPerTon: 0,
      mechanismDieselPerTon: 0,
      actualGasPerTon: 0,
      actualDieselPerTon: 0,
    }
  }

  if (controlledMechanism || controlledActual) {
    const mechanism = controlledMechanism ?? controlledActual
    if (!mechanism) throw new Error('调控公告金额解析失败')
    const mechanismGasPerTon = signed(mechanism[1], mechanism[2])
    const mechanismDieselPerTon = signed(mechanism[1], mechanism[3])
    const actualGasPerTon = controlledActual
      ? signed(controlledActual[1], controlledActual[2])
      : mechanismGasPerTon
    const actualDieselPerTon = controlledActual
      ? signed(controlledActual[1], controlledActual[3])
      : mechanismDieselPerTon
    return {
      kind: 'controlled' as const,
      mechanismGasPerTon,
      mechanismDieselPerTon,
      actualGasPerTon,
      actualDieselPerTon,
    }
  }

  if (normal) {
    const gas = signed(normal[1], normal[2])
    const diesel = normal[3] !== undefined ? signed(normal[1], normal[3]) : gas
    return {
      kind: 'normal' as const,
      mechanismGasPerTon: gas,
      mechanismDieselPerTon: diesel,
      actualGasPerTon: gas,
      actualDieselPerTon: diesel,
    }
  }

  throw new Error('官方调价公告金额解析失败')
}

async function fetchNdrcaAnnouncement(): Promise<OfficialAnnouncement> {
  const items = new Map<string, OfficialItem>()
  const base = 'https://www.ndrc.gov.cn/xwdt/xwfb/'
  for (let page = 0; page < 5; page++) {
    const url = page === 0 ? base : `${base}index_${page}.html`
    const html = await fetchText(url)
    const $ = cheerio.load(html)
    $('li a[href*="t20"]').each((_, anchor) => {
      const title = $(anchor).attr('title') || $(anchor).text().trim()
      if (!/成品油价格/.test(title)) return
      const raw = $(anchor).parent().find('span').text().trim() || title
      const date = normalizeDate(raw)
      const href = $(anchor).attr('href')
      if (!date || !href || items.has(date)) return
      items.set(date, { date, title, url: new URL(href, url).href })
    })
    if (items.size >= 3) break
  }

  const sorted = [...items.values()].sort((a, b) => b.date.localeCompare(a.date))
  if (!sorted.length) throw new Error('未找到发改委成品油公告')
  const latest = sorted[0]
  const html = await fetchText(latest.url)
  const $ = cheerio.load(html)
  const text = ($('.TRS_Editor').text() || $('body').text()).replace(/\s+/g, ' ')
  const parsed = parseOfficialText(text)
  const recent = sorted
    .slice(0, 3)
    .map((item) => ({ date: item.date, title: item.title, controlled: /调控/.test(item.title) }))

  return {
    ...latest,
    effectiveISO: `${latest.date}T16:00:00.000Z`,
    ...parsed,
    controlled: parsed.kind === 'controlled',
    recent,
  }
}

async function fetchMofcomAnnouncement(): Promise<OfficialAnnouncement> {
  const listUrl = 'https://oilsyggs.mofcom.gov.cn/oil/gzdt/page1.html'
  const html = await fetchText(listUrl)
  const $ = cheerio.load(html)
  let found: OfficialItem | null = null
  $('.m-page-list-wrap li a').each((_, anchor) => {
    if (found) return
    const title = $(anchor).attr('title') || $(anchor).text().trim()
    if (!/成品油价格/.test(title)) return
    const raw = $(anchor).parent().find('.u-time').attr('title') || title
    const date = normalizeDate(raw)
    const href = $(anchor).attr('href')
    if (!date || !href) return
    found = { date, title, url: new URL(href, listUrl).href }
  })
  if (!found) throw new Error('未找到商务部成品油公告')
  const item = found as OfficialItem
  const article = await fetchText(item.url)
  const articleDoc = cheerio.load(article)
  const text = articleDoc('body').text().replace(/\s+/g, ' ')
  const parsed = parseOfficialText(text)
  return {
    ...item,
    effectiveISO: `${item.date}T16:00:00.000Z`,
    ...parsed,
    controlled: parsed.kind === 'controlled',
    recent: [{ date: item.date, title: item.title, controlled: parsed.kind === 'controlled' }],
  }
}

async function fetchOfficialAnnouncement(nowMs: number): Promise<OfficialAnnouncement> {
  const today = getShanghaiParts(new Date(nowMs)).date
  let result: OfficialAnnouncement
  try {
    result = await fetchNdrcaAnnouncement()
  } catch {
    result = await fetchMofcomAnnouncement()
  }
  if (result.date > today) throw new Error('官方公告日期晚于今天')
  return result
}

const officialSnapshot = createSnapshot<OfficialAnnouncement>('official', {
  ttlMs: CACHE_TTL_MS,
  cooldownMs: FAILURE_COOLDOWN_MS,
  load: ({ nowMs }) => fetchOfficialAnnouncement(nowMs),
  degrade: (data) => ({ ...data, stale: true }),
})

export async function getLatestOfficial(
  nowMs: number = Date.now(),
  force = false,
): Promise<OfficialAnnouncement | null> {
  try {
    const snapshot = await officialSnapshot.get({ nowMs, force })
    return snapshot.data
  } catch {
    return null
  }
}

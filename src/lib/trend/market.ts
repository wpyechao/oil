const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36'
const TENCENT_HQ_URL = 'https://qt.gtimg.cn/q=hf_OIL,hf_CL'
const TENCENT_HEADERS = { 'User-Agent': UA }
const LIVE_TIMEOUT_MS = 8_000
const HISTORY_TIMEOUT_MS = 12_000
const HISTORY_TTL_MS = 6 * 60 * 60 * 1000

export type OilSymbol = 'brent' | 'wti' | 'sc'
export type DailyPoint = { date: string; close: number }
export type MarketSeries = Partial<Record<OilSymbol, DailyPoint[]>>
export type LiveQuote = {
  price: number
  date?: string
  time?: string
  citedAtMs: number
}
export type MarketQuotes = Partial<Record<OilSymbol, LiveQuote>>
export type MarketData = {
  quotes: MarketQuotes
  series: MarketSeries
  stale: boolean
  fetchedAtMs: number
}

type MarketGlobal = typeof globalThis & {
  __oilMarketHistoryCache?: { series: MarketSeries; fetchedAtMs: number }
}

async function fetchWithTimeout(url: string, ms: number, headers: Record<string, string> = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    return await fetch(url, { headers, signal: controller.signal, cache: 'no-store' })
  } finally {
    clearTimeout(timer)
  }
}

function parseJsonpArray(text: string): unknown[] {
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start < 0 || end < start) throw new Error('行情 JSONP 结构异常')
  const parsed: unknown = JSON.parse(text.slice(start, end + 1))
  if (!Array.isArray(parsed)) throw new Error('行情 JSONP 不是数组')
  return parsed
}

function isValidDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function isValidTime(value: unknown): value is string {
  return typeof value === 'string' && /^\d{2}:\d{2}:\d{2}$/.test(value)
}

function citedAtFrom(date: string | undefined, time: string | undefined, nowMs: number): number {
  if (!date) return nowMs
  if (time) {
    const parsed = Date.parse(`${date}T${time}+08:00`)
    if (Number.isFinite(parsed)) return parsed
  }
  const noon = Date.parse(`${date}T15:00:00+08:00`)
  return Number.isFinite(noon) ? noon : nowMs
}

function parseHfQuote(fields: string[], nowMs: number): LiveQuote | null {
  const price = Number(fields[0])
  if (!Number.isFinite(price) || price <= 0) return null
  const date = isValidDate(fields[12]) ? fields[12] : undefined
  const time = isValidTime(fields[6]) ? fields[6] : undefined
  return {
    price,
    date,
    time,
    citedAtMs: citedAtFrom(date, time, nowMs),
  }
}

function parseTencentHq(text: string, nowMs: number): MarketQuotes {
  const quotes: MarketQuotes = {}
  const pattern = /v_(hf_OIL|hf_CL)="([^"]*)"/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text))) {
    const quote = parseHfQuote(match[2].split(','), nowMs)
    if (quote) quotes[match[1] === 'hf_OIL' ? 'brent' : 'wti'] = quote
  }
  return quotes
}

async function fetchTencentQuotes(nowMs: number): Promise<MarketQuotes> {
  const response = await fetchWithTimeout(TENCENT_HQ_URL, LIVE_TIMEOUT_MS, TENCENT_HEADERS)
  if (!response.ok) throw new Error(`腾讯行情 HTTP ${response.status}`)
  const buffer = await response.arrayBuffer()
  return parseTencentHq(new TextDecoder('gbk').decode(buffer), nowMs)
}

async function fetchGlobalDaily(symbol: 'OIL' | 'CL'): Promise<DailyPoint[]> {
  const url = `https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20_t/GlobalFuturesService.getGlobalFuturesDailyKLine?symbol=${symbol}`
  const response = await fetchWithTimeout(url, HISTORY_TIMEOUT_MS, {
    'User-Agent': UA,
  })
  if (!response.ok) throw new Error(`新浪日 K HTTP ${response.status}`)
  const rows = parseJsonpArray(await response.text())
  const points: DailyPoint[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const item = row as { date?: unknown; close?: unknown }
    const close = Number(item.close)
    if (typeof item.date === 'string' && Number.isFinite(close) && close > 0) {
      points.push({ date: item.date, close })
    }
  }
  if (!points.length) throw new Error(`新浪日 K 无有效数据 ${symbol}`)
  return points
}

async function fetchScDaily(): Promise<DailyPoint[]> {
  const url =
    'https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20_t/InnerFuturesNewService.getDailyKLine?symbol=SC0'
  const response = await fetchWithTimeout(url, HISTORY_TIMEOUT_MS, {
    'User-Agent': UA,
  })
  if (!response.ok) throw new Error(`新浪 SC 日 K HTTP ${response.status}`)
  const rows = parseJsonpArray(await response.text())
  const points: DailyPoint[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const item = row as { d?: unknown; c?: unknown }
    const close = Number(item.c)
    if (typeof item.d === 'string' && Number.isFinite(close) && close > 0) {
      points.push({ date: item.d, close })
    }
  }
  if (!points.length) throw new Error('新浪 SC 日 K 无有效数据')
  return points
}

async function getMarketHistory(): Promise<{ series: MarketSeries; stale: boolean }> {
  const g = globalThis as MarketGlobal
  const cached = g.__oilMarketHistoryCache
  if (cached && Date.now() - cached.fetchedAtMs < HISTORY_TTL_MS) {
    return { series: cached.series, stale: false }
  }

  const [brent, wti, sc] = await Promise.allSettled([
    fetchGlobalDaily('OIL'),
    fetchGlobalDaily('CL'),
    fetchScDaily(),
  ])
  const next: MarketSeries = {}
  let failed = 0
  if (brent.status === 'fulfilled') next.brent = brent.value
  else failed += 1
  if (wti.status === 'fulfilled') next.wti = wti.value
  else failed += 1
  if (sc.status === 'fulfilled') next.sc = sc.value
  else failed += 1

  const hasEnough = (next.wti?.length ?? 0) >= 20 || (next.brent?.length ?? 0) >= 20
  if (!hasEnough) {
    if (cached) return { series: cached.series, stale: true }
    throw new Error('原油历史日 K 抓取失败')
  }

  if (cached) {
    if (!next.brent && cached.series.brent) next.brent = cached.series.brent
    if (!next.wti && cached.series.wti) next.wti = cached.series.wti
    if (!next.sc && cached.series.sc) next.sc = cached.series.sc
  }

  g.__oilMarketHistoryCache = { series: next, fetchedAtMs: Date.now() }
  return { series: next, stale: failed > 0 }
}

export async function getMarketData(nowMs: number = Date.now()): Promise<MarketData> {
  const [quotes, historyResult] = await Promise.all([
    fetchTencentQuotes(nowMs),
    getMarketHistory(),
  ])
  if (!quotes.brent && !quotes.wti && !quotes.sc) {
    throw new Error('腾讯实时原油行情不可用')
  }
  return {
    quotes,
    series: historyResult.series,
    stale: historyResult.stale,
    fetchedAtMs: nowMs,
  }
}

const SINA_HQ_URL = 'https://hq.sinajs.cn/list=hf_CL,hf_OIL,nf_SC0,USDCNY'
const SINA_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36',
  Referer: 'https://finance.sina.com.cn/',
}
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
export type MarketQuotes = Partial<Record<OilSymbol | 'usdcny', LiveQuote>>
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

function parseSinaHq(text: string, nowMs: number): MarketQuotes {
  const quotes: MarketQuotes = {}
  const pattern = /var hq_str_([A-Za-z0-9_]+)="([^"]*)";/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text))) {
    const symbol = match[1]
    const fields = match[2].split(',')
    if (symbol === 'hf_OIL' || symbol === 'hf_CL') {
      const price = Number(fields[0])
      if (!Number.isFinite(price) || price <= 0) continue
      const date = isValidDate(fields[12]) ? fields[12] : undefined
      const time = isValidTime(fields[6]) ? fields[6] : undefined
      quotes[symbol === 'hf_OIL' ? 'brent' : 'wti'] = {
        price,
        date,
        time,
        citedAtMs: citedAtFrom(date, time, nowMs),
      }
      continue
    }
    if (symbol === 'nf_SC0') {
      const price = Number(fields[8])
      const date = fields.find(isValidDate)
      if (!Number.isFinite(price) || price <= 0) continue
      quotes.sc = { price, date, citedAtMs: citedAtFrom(date, undefined, nowMs) }
      continue
    }
    if (symbol === 'USDCNY') {
      const price = Number(fields[1])
      const date = fields.find(isValidDate)
      const time = isValidTime(fields[0]) ? fields[0] : undefined
      if (!Number.isFinite(price) || price <= 0) continue
      quotes.usdcny = { price, date, time, citedAtMs: citedAtFrom(date, time, nowMs) }
    }
  }
  return quotes
}

async function fetchSinaQuotes(nowMs: number): Promise<MarketQuotes> {
  const response = await fetchWithTimeout(SINA_HQ_URL, LIVE_TIMEOUT_MS, SINA_HEADERS)
  if (!response.ok) throw new Error(`新浪行情 HTTP ${response.status}`)
  const buffer = await response.arrayBuffer()
  const text = new TextDecoder('gbk').decode(buffer)
  return parseSinaHq(text, nowMs)
}

async function fetchEastmoneyQuote(secid: string, nowMs: number): Promise<LiveQuote | null> {
  const url = `https://push2.eastmoney.com/api/qt/stock/get?secid=${secid}&fields=f43,f44,f45,f46,f57,f58,f60,f170`
  const response = await fetchWithTimeout(url, LIVE_TIMEOUT_MS, {
    'User-Agent': SINA_HEADERS['User-Agent'],
    Referer: 'https://quote.eastmoney.com/',
  })
  if (!response.ok) return null
  const payload = (await response.json()) as {
    data?: { f43?: number; f44?: number; f45?: number; f46?: number; f60?: number }
  }
  const raw = Number(payload.data?.f43)
  if (!Number.isFinite(raw) || raw <= 0) return null
  const price = raw / 100
  return { price, citedAtMs: nowMs }
}

async function fetchEastmoneyFallback(nowMs: number): Promise<MarketQuotes> {
  const quotes: MarketQuotes = {}
  const [brent, wti] = await Promise.allSettled([
    fetchEastmoneyQuote('112.B00Y', nowMs),
    fetchEastmoneyQuote('102.CL00Y', nowMs),
  ])
  if (brent.status === 'fulfilled' && brent.value) quotes.brent = brent.value
  if (wti.status === 'fulfilled' && wti.value) quotes.wti = wti.value
  return quotes
}

async function fetchLiveQuotes(nowMs: number): Promise<{ quotes: MarketQuotes; stale: boolean }> {
  let quotes: MarketQuotes = {}
  let stale = false
  try {
    quotes = await fetchSinaQuotes(nowMs)
  } catch {
    stale = true
  }
  if (!quotes.brent || !quotes.wti) {
    try {
      const fallback = await fetchEastmoneyFallback(nowMs)
      quotes = { ...fallback, ...quotes }
      stale = stale && !fallback.brent && !fallback.wti
    } catch {
      // 备用源也失败时，保留已有行情；完全缺失由上层降级
    }
  }
  return { quotes, stale }
}

async function fetchGlobalDaily(symbol: 'OIL' | 'CL'): Promise<DailyPoint[]> {
  const url = `https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20_t/GlobalFuturesService.getGlobalFuturesDailyKLine?symbol=${symbol}`
  const response = await fetchWithTimeout(url, HISTORY_TIMEOUT_MS, {
    'User-Agent': SINA_HEADERS['User-Agent'],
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
    'User-Agent': SINA_HEADERS['User-Agent'],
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
  const [quotesResult, historyResult] = await Promise.all([
    fetchLiveQuotes(nowMs),
    getMarketHistory(),
  ])
  const quotes = quotesResult.quotes
  if (!quotes.brent && !quotes.wti && !quotes.sc) {
    throw new Error('实时原油行情全部不可用')
  }
  return {
    quotes,
    series: historyResult.series,
    stale: quotesResult.stale || historyResult.stale,
    fetchedAtMs: nowMs,
  }
}

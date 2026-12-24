/** 趋势测算所需的外部事实（官方公告、原油行情）；只描述形状，不含抓取实现。 */

export type OfficialKind = 'normal' | 'controlled' | 'flat'

export type OfficialAnnouncement = {
  date: string
  effectiveISO: string
  title: string
  url: string
  kind: OfficialKind
  mechanismGasPerTon: number
  mechanismDieselPerTon: number
  actualGasPerTon: number
  actualDieselPerTon: number
  controlled: boolean
  recent: { date: string; title: string; controlled: boolean }[]
  stale?: boolean
}

export type OilSymbol = 'brent' | 'wti' | 'sc'

export type DailyPoint = {
  date: string
  close: number
}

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

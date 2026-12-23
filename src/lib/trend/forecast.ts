import type {
  ConfidenceFactor,
  FuelGrade,
  GradeChange,
  OfficialTrendMeta,
  Trend,
  TrendDirection,
} from '../types'
import {
  addWorkdays,
  endOfShanghaiDayISO,
  formatShanghaiMonthDay,
  getShanghaiParts,
  isWorkday,
  lastWorkdays,
  workdaysBetween,
} from './calendar'
import { getMarketData, type DailyPoint, type LiveQuote, type MarketData, type OilSymbol } from './market'
import { getLatestOfficial, type OfficialAnnouncement } from './official'

export const TOTAL_WORKDAYS = 10
export const THRESHOLD_PER_TON = 50

/** 各标号每吨折合升数（92/95/98 按密度近似，0# 柴油按 1176 L/吨）。 */
export const GRADE_LITERS_PER_TON: Record<FuelGrade, number> = {
  '92': 1388,
  '95': 1360,
  '98': 1330,
  '0': 1176,
}

type AnchorConfig = {
  key: OilSymbol
  label: string
  weight: number
  gasCoef: number
  dieselCoef: number
}

/** 系数由 scripts/backtest-trend.mjs 用 2024-03 以来官方公告回测拟合。 */
export const TREND_MODEL = {
  calibrationPeriod: '2024-03 ~ 2026-12',
  anchors: [
    { key: 'brent', label: '布伦特', weight: 0.35, gasCoef: 61.19, dieselCoef: 58.91 },
    { key: 'wti', label: 'WTI', weight: 0.25, gasCoef: 65.4, dieselCoef: 62.93 },
    { key: 'sc', label: '上海原油 SC', weight: 0.4, gasCoef: 8.14, dieselCoef: 7.83 },
  ] satisfies AnchorConfig[],
  /** 按第 N 个工作日（0=周期尚未开始，10=窗口日）给的误差带（元/吨）。 */
  errorMarginByElapsed: [175, 168, 143, 118, 110, 100, 89, 85, 77, 77, 75],
} as const

const DIRECTIONS: Record<TrendDirection, string> = { up: '上调', down: '下调', flat: '搁浅' }

function directionLabel(direction: TrendDirection): string {
  return DIRECTIONS[direction]
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function round(value: number, digits = 3): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function directionFromPerTon(raw: number): TrendDirection {
  if (Math.abs(raw) < THRESHOLD_PER_TON) return 'flat'
  return raw > 0 ? 'up' : 'down'
}

function directionFromAmount(amount: number): TrendDirection {
  if (amount > 0) return 'up'
  if (amount < 0) return 'down'
  return 'flat'
}

function priceOnOrBefore(series: DailyPoint[] | undefined, date: string): number | null {
  if (!series?.length) return null
  let low = 0
  let high = series.length - 1
  let answer: number | null = null
  while (low <= high) {
    const mid = (low + high) >> 1
    if (series[mid].date <= date) {
      answer = series[mid].close
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return answer
}

function averageOnSeries(series: DailyPoint[] | undefined, dates: string[]): number | null {
  if (!series?.length || !dates.length) return null
  let sum = 0
  for (const date of dates) {
    const value = priceOnOrBefore(series, date)
    if (value === null) return null
    sum += value
  }
  return sum / dates.length
}

function livePrice(
  series: DailyPoint[] | undefined,
  quote: LiveQuote | undefined,
  today: string,
): number | null {
  if (quote && Number.isFinite(quote.price) && quote.price > 0) return quote.price
  return priceOnOrBefore(series, today)
}

function buildGradeChanges(
  gasDirection: TrendDirection,
  dieselDirection: TrendDirection,
  gasMagnitude: number,
  dieselMagnitude: number,
  gasMinPerTon: number,
  gasMaxPerTon: number,
  dieselMinPerTon: number,
  dieselMaxPerTon: number,
): Record<FuelGrade, GradeChange> {
  const build = (
    grade: FuelGrade,
    direction: TrendDirection,
    magnitude: number,
    minPerTon: number,
    maxPerTon: number,
  ): GradeChange => {
    if (direction === 'flat') return { point: 0, min: 0, max: 0 }
    const factor = GRADE_LITERS_PER_TON[grade]
    return {
      point: round(magnitude / factor),
      min: round(minPerTon / factor),
      max: round(maxPerTon / factor),
    }
  }
  return {
    '92': build('92', gasDirection, gasMagnitude, gasMinPerTon, gasMaxPerTon),
    '95': build('95', gasDirection, gasMagnitude, gasMinPerTon, gasMaxPerTon),
    '98': build('98', gasDirection, gasMagnitude, gasMinPerTon, gasMaxPerTon),
    '0': build('0', dieselDirection, dieselMagnitude, dieselMinPerTon, dieselMaxPerTon),
  }
}

function formatAsOfLabel(ms: number): string {
  const parts = getShanghaiParts(new Date(ms))
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${parts.month}月${parts.day}日 ${pad(parts.hour)}:${pad(parts.minute)}`
}

function buildOfficialTrend(official: OfficialAnnouncement, nowMs: number): Trend {
  const direction = directionFromAmount(official.actualGasPerTon)
  const dieselDirection = directionFromAmount(official.actualDieselPerTon)
  const gasMagnitude = Math.abs(official.actualGasPerTon)
  const dieselMagnitude = Math.abs(official.actualDieselPerTon)
  const literByGrade = buildGradeChanges(
    direction,
    dieselDirection,
    gasMagnitude,
    dieselMagnitude,
    gasMagnitude,
    gasMagnitude,
    dieselMagnitude,
    dieselMagnitude,
  )
  const officialMeta: OfficialTrendMeta = {
    date: official.date,
    url: official.url,
    kind: official.kind,
    mechanismGasPerTon: official.mechanismGasPerTon,
    mechanismDieselPerTon: official.mechanismDieselPerTon,
    actualGasPerTon: official.actualGasPerTon,
    actualDieselPerTon: official.actualDieselPerTon,
  }
  const label = formatShanghaiMonthDay(official.date)
  return {
    nextLabel: `${label} 24:00`,
    nextISO: official.effectiveISO,
    direction,
    directionLabel: directionLabel(direction),
    changePerTon: Math.round(gasMagnitude),
    dieselDirection,
    dieselDirectionLabel: directionLabel(dieselDirection),
    dieselChangePerTon: Math.round(dieselMagnitude),
    literMin: Math.min(...Object.values(literByGrade).map((item) => item.min)),
    literMax: Math.max(...Object.values(literByGrade).map((item) => item.max)),
    literByGrade,
    perTonMin: Math.round(gasMagnitude),
    perTonMax: Math.round(gasMagnitude),
    dieselPerTonMin: Math.round(dieselMagnitude),
    dieselPerTonMax: Math.round(dieselMagnitude),
    status: 'official',
    source: 'official',
    confidence: 100,
    confidenceFactors: [],
    confidenceSummary: '官方公告已发布，最终结果以公告为准，置信度 100%。',
    asOf: new Date(nowMs).toISOString(),
    asOfLabel: `${label} 官方公告`,
    elapsedWorkdays: TOTAL_WORKDAYS,
    totalWorkdays: TOTAL_WORKDAYS,
    official: officialMeta,
    stale: official.stale,
    raw:
      official.kind === 'controlled'
        ? `官方调控公告：按机制应${official.mechanismGasPerTon >= 0 ? '上调' : '下调'} ${Math.abs(official.mechanismGasPerTon)} 元/吨，调控后实际${official.actualGasPerTon >= 0 ? '上调' : '下调'} ${gasMagnitude} 元/吨。`
        : `官方公告：汽、柴油每吨分别${official.actualGasPerTon >= 0 ? '上调' : '下调'} ${Math.round(Math.abs(official.actualGasPerTon))} 元、${Math.round(Math.abs(official.actualDieselPerTon))} 元。`,
  }
}

function buildForecastTrend(
  official: OfficialAnnouncement,
  market: MarketData,
  nowMs: number,
): Trend | null {
  const nowParts = getShanghaiParts(new Date(nowMs))
  const today = nowParts.date
  const nextDate = addWorkdays(official.date, TOTAL_WORKDAYS)
  const nextISO = endOfShanghaiDayISO(nextDate)
  const nextLabel = `${formatShanghaiMonthDay(nextDate)} 24:00`
  const cycleDates = workdaysBetween(official.date, nextDate)
  const cappedToday = today < nextDate ? today : nextDate
  const elapsedDates = workdaysBetween(official.date, cappedToday)
  const elapsedWorkdays = Math.min(TOTAL_WORKDAYS, elapsedDates.length)
  const todayIsCurrentDay =
    today <= nextDate && isWorkday(today) && elapsedDates.at(-1) === today && elapsedWorkdays > 0
  const completedDates = todayIsCurrentDay ? elapsedDates.slice(0, -1) : elapsedDates
  const liveDays = TOTAL_WORKDAYS - completedDates.length
  const baselineDates = lastWorkdays(official.date, TOTAL_WORKDAYS)

  const available: {
    anchor: AnchorConfig
    gasRaw: number
    dieselRaw: number
  }[] = []

  for (const anchor of TREND_MODEL.anchors) {
    const series = market.series[anchor.key]
    const quote = market.quotes[anchor.key]
    const baseline = averageOnSeries(series, baselineDates)
    if (baseline === null) continue

    let completedSum = 0
    let completedOk = true
    for (const date of completedDates) {
      const value = priceOnOrBefore(series, date)
      if (value === null) {
        completedOk = false
        break
      }
      completedSum += value
    }
    if (!completedOk) continue

    let projected = completedSum
    if (liveDays > 0) {
      const live = livePrice(series, quote, today)
      if (live === null) continue
      projected += live * liveDays
    }
    const delta = projected / TOTAL_WORKDAYS - baseline
    available.push({
      anchor,
      gasRaw: delta * anchor.gasCoef,
      dieselRaw: delta * anchor.dieselCoef,
    })
  }

  if (!available.length) return null

  const totalWeight = available.reduce((sum, item) => sum + item.anchor.weight, 0)
  const gasRaw =
    available.reduce((sum, item) => sum + item.anchor.weight * item.gasRaw, 0) / totalWeight
  const dieselRaw =
    available.reduce((sum, item) => sum + item.anchor.weight * item.dieselRaw, 0) / totalWeight

  const gasDirection = directionFromPerTon(gasRaw)
  const dieselDirection = directionFromPerTon(dieselRaw)
  const gasMagnitude = gasDirection === 'flat' ? 0 : Math.abs(gasRaw)
  const dieselMagnitude = dieselDirection === 'flat' ? 0 : Math.abs(dieselRaw)
  const progress = elapsedWorkdays / TOTAL_WORKDAYS
  const marginIndex = clamp(elapsedWorkdays, 0, TOTAL_WORKDAYS)
  const margin = TREND_MODEL.errorMarginByElapsed[marginIndex] ?? 75
  const gasMinPerTon = gasDirection === 'flat' ? 0 : Math.max(0, Math.round(gasMagnitude - margin))
  const gasMaxPerTon = gasDirection === 'flat' ? 0 : Math.round(gasMagnitude + margin)
  const dieselMinPerTon =
    dieselDirection === 'flat' ? 0 : Math.max(0, Math.round(dieselMagnitude - margin))
  const dieselMaxPerTon =
    dieselDirection === 'flat' ? 0 : Math.round(dieselMagnitude + margin)
  const literByGrade = buildGradeChanges(
    gasDirection,
    dieselDirection,
    gasMagnitude,
    dieselMagnitude,
    gasMinPerTon,
    gasMaxPerTon,
    dieselMinPerTon,
    dieselMaxPerTon,
  )

  const liveQuotes = available.filter((item) => {
    const quote = market.quotes[item.anchor.key]
    return Boolean(quote && Number.isFinite(quote.price) && quote.price > 0)
  }).length

  const anchorCount = available.length
  let dataScore =
    anchorCount >= 3
      ? liveQuotes >= 2
        ? 100
        : 78
      : anchorCount === 2
        ? liveQuotes >= 1
          ? 75
          : 55
        : 45
  if (market.stale) dataScore = Math.min(dataScore, 55)

  const thresholdMargin = Math.abs(Math.abs(gasRaw) - THRESHOLD_PER_TON)
  const thresholdScore = clamp(Math.round(((thresholdMargin - 5) / 120) * 100), 0, 100)

  const sourceDirections = available.map((item) => directionFromPerTon(item.gasRaw))
  const agreementMatches = sourceDirections.filter((dir) => dir === gasDirection).length
  const agreementScore = Math.round((agreementMatches / anchorCount) * 100)

  let policyScore = 100
  let policyCap: number | null = null
  let policyNote = '近期公告未见调控'
  const recentControlled = official.recent.filter((item) => item.controlled)
  if (official.kind === 'controlled') {
    policyScore = 25
    policyCap = 60
    policyNote = '上一轮官方公告实施调控'
  } else if (recentControlled.length > 0) {
    policyScore = 55
    policyCap = 78
    policyNote = '近三轮公告出现调控'
  }
  const brentLive = market.quotes.brent?.price
  if (brentLive !== undefined && Number.isFinite(brentLive)) {
    if (brentLive >= 130 || brentLive <= 40) {
      policyScore = Math.min(policyScore, 10)
      policyCap = Math.min(policyCap ?? 100, 45)
      policyNote = '油价触及 40/130 美元调控边界'
    } else if (brentLive >= 120 || brentLive <= 45) {
      policyScore = Math.min(policyScore, 50)
      policyCap = Math.min(policyCap ?? 100, 75)
      policyNote = '油价接近 40/130 美元调控边界'
    }
  }

  const progressScore = 20 + 80 * progress
  const weighted =
    0.45 * progressScore +
    0.2 * dataScore +
    0.15 * thresholdScore +
    0.1 * agreementScore +
    0.1 * policyScore
  const damping = 0.55 + 0.45 * progress
  const forecastCap = Math.min(policyCap ?? 92, market.stale ? 60 : 92)
  const confidence = clamp(Math.round(weighted * damping), 15, forecastCap)

  const factors: ConfidenceFactor[] = [
    {
      key: 'progress',
      label: '周期进度',
      score: Math.round(progressScore),
      weight: 45,
      note: `第 ${elapsedWorkdays}/${TOTAL_WORKDAYS} 个工作日`,
    },
    {
      key: 'data',
      label: '数据质量',
      score: dataScore,
      weight: 20,
      note: `${anchorCount}/3 路行情可用，${liveQuotes} 路为实时报价${market.stale ? '（存在降级源）' : ''}`,
    },
    {
      key: 'threshold',
      label: '阈值安全',
      score: thresholdScore,
      weight: 15,
      note:
        gasDirection === 'flat'
          ? '预测在 50 元/吨搁浅线附近'
          : `距 50 元/吨搁浅线 ${Math.round(thresholdMargin)} 元/吨`,
    },
    {
      key: 'agreement',
      label: '多源一致',
      score: agreementScore,
      weight: 10,
      note: `${agreementMatches}/${anchorCount} 路方向一致`,
    },
    {
      key: 'policy',
      label: '政策稳定',
      score: policyScore,
      weight: 10,
      note: policyNote,
    },
  ]
  const factorSummary = factors
    .map((item) => `${item.label} ${item.score}×${item.weight}%`)
    .join(' + ')
  const confidenceSummary = `置信度 ${confidence}%：${factorSummary}；按工作日进度 ${Math.round(progress * 100)}% 校准。仅作模型可信度参考，非官方概率。`

  const asOfMs =
    available
      .map((item) => market.quotes[item.anchor.key]?.citedAtMs ?? 0)
      .filter((value) => Number.isFinite(value) && value > 0)
      .sort((a, b) => b - a)[0] ?? nowMs

  return {
    nextLabel,
    nextISO,
    direction: gasDirection,
    directionLabel: directionLabel(gasDirection),
    changePerTon: gasDirection === 'flat' ? 0 : Math.round(gasMagnitude),
    dieselDirection,
    dieselDirectionLabel: directionLabel(dieselDirection),
    dieselChangePerTon: dieselDirection === 'flat' ? 0 : Math.round(dieselMagnitude),
    literMin: Math.min(...Object.values(literByGrade).map((item) => item.min)),
    literMax: Math.max(...Object.values(literByGrade).map((item) => item.max)),
    literByGrade,
    perTonMin: gasMinPerTon,
    perTonMax: gasMaxPerTon,
    dieselPerTonMin: dieselMinPerTon,
    dieselPerTonMax: dieselMaxPerTon,
    status: 'forecast',
    source: 'model',
    confidence,
    confidenceFactors: factors,
    confidenceSummary,
    asOf: new Date(asOfMs).toISOString(),
    asOfLabel: formatAsOfLabel(asOfMs),
    elapsedWorkdays,
    totalWorkdays: TOTAL_WORKDAYS,
    stale: market.stale,
    raw: `基于布伦特/WTI/上海原油实时行情，按 10 个工作日移动均价与 ${TREND_MODEL.calibrationPeriod} 官方公告回测校准测算；当前周期 ${elapsedWorkdays}/${TOTAL_WORKDAYS} 个工作日。`,
  }
}

export async function buildTrend(nowMs: number = Date.now()): Promise<Trend | null> {
  const official = await getLatestOfficial(nowMs)
  if (!official) return null
  const effectiveMs = Date.parse(official.effectiveISO)
  if (Number.isFinite(effectiveMs) && nowMs < effectiveMs) {
    return buildOfficialTrend(official, nowMs)
  }
  const market = await getMarketData(nowMs)
  return buildForecastTrend(official, market, nowMs)
}

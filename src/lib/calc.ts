import type { FuelGrade, OilSnapshot, Trend, TrendDirection } from './types'

export const ADJUST_WINDOW_DAYS = 14
export const ADJUST_WINDOW_MS = ADJUST_WINDOW_DAYS * 24 * 60 * 60 * 1000
export const AVG_FUEL_PER_100KM = 7.8

export type DueTag = '今天' | '明天' | '后天'

export type WindowClock = {
  remainingMs: number
  elapsedRatio: number
  passed: boolean
}

export type NumberRange = {
  min: number
  max: number
  mid: number
}

export type CostImpact = {
  direction: TrendDirection
  perLiter: NumberRange
  cost50: NumberRange
  liters200Now: number
  liters200After: NumberRange
  liters200Change: NumberRange
}

export type CountdownParts = {
  days: number
  hours: number
  minutes: number
  seconds: number
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

export function getWindowClock(nextISO: string | null | undefined, nowMs: number): WindowClock | null {
  if (!nextISO) return null
  const target = Date.parse(nextISO)
  if (!Number.isFinite(target)) return null

  const rawRemaining = target - nowMs
  const passed = rawRemaining <= 0
  const remainingMs = Math.max(0, rawRemaining)
  const elapsedRatio = passed ? 1 : clamp01(1 - remainingMs / ADJUST_WINDOW_MS)

  return { remainingMs, elapsedRatio, passed }
}

export function splitRemaining(ms: number): CountdownParts {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  }
}

function shanghaiDayStart(ms: number): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms))
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0)
  return Date.UTC(read('year'), read('month') - 1, read('day'))
}

export function getDueTag(nextISO: string | null | undefined, nowMs: number): DueTag | null {
  if (!nextISO) return null
  const target = Date.parse(nextISO)
  if (!Number.isFinite(target) || target <= nowMs) return null
  const diffDays = Math.round((shanghaiDayStart(target) - shanghaiDayStart(nowMs)) / 86_400_000)
  if (diffDays === 0) return '今天'
  if (diffDays === 1) return '明天'
  if (diffDays === 2) return '后天'
  return null
}

export function rangeToKm(range: NumberRange): NumberRange {
  const factor = 100 / AVG_FUEL_PER_100KM
  return { min: range.min * factor, max: range.max * factor, mid: range.mid * factor }
}

function makeRange(a: number, b: number): NumberRange {
  const min = Math.min(a, b)
  const max = Math.max(a, b)
  return { min, max, mid: (min + max) / 2 }
}

export function getGradeDirection(trend: Trend | null, grade: FuelGrade): TrendDirection {
  if (!trend) return 'flat'
  return grade === '0' ? trend.dieselDirection : trend.direction
}

export function getGradeChange(trend: Trend | null, grade: FuelGrade) {
  if (!trend) return null
  return trend.literByGrade[grade] ?? null
}

export function getGradePerTon(trend: Trend | null, grade: FuelGrade): number {
  if (!trend) return 0
  return grade === '0' ? trend.dieselChangePerTon : trend.changePerTon
}

export function getCostImpact(
  trend: Trend | null,
  gradePrice: number,
  grade: FuelGrade = '95',
): CostImpact | null {
  if (!trend || !Number.isFinite(gradePrice) || gradePrice <= 0) return null
  const direction = getGradeDirection(trend, grade)
  const change = trend.literByGrade[grade]
  if (!change) return null

  if (direction === 'flat') {
    const zero = { min: 0, max: 0, mid: 0 }
    return {
      direction: 'flat',
      perLiter: zero,
      cost50: zero,
      liters200Now: 200 / gradePrice,
      liters200After: { min: 200 / gradePrice, max: 200 / gradePrice, mid: 200 / gradePrice },
      liters200Change: zero,
    }
  }

  const sign = direction === 'down' ? -1 : 1
  const perLiter = makeRange(sign * change.min, sign * change.max)
  if (perLiter.min === 0 && perLiter.max === 0) return null

  const afterMinPrice = Math.max(0.01, gradePrice + perLiter.min)
  const afterMaxPrice = Math.max(0.01, gradePrice + perLiter.max)
  const litersLow = 200 / afterMaxPrice
  const litersHigh = 200 / afterMinPrice
  const litersNow = 200 / gradePrice

  return {
    direction,
    perLiter,
    cost50: makeRange(perLiter.min * 50, perLiter.max * 50),
    liters200Now: litersNow,
    liters200After: makeRange(litersLow, litersHigh),
    liters200Change: makeRange(litersLow - litersNow, litersHigh - litersNow),
  }
}

export function pickGradePrice(snapshot: OilSnapshot, provinceName: string, grade: FuelGrade) {
  const province = snapshot.provinces.find((item) => item.name === provinceName)
  return province ? province.prices[grade] : null
}

export function formatRange(
  range: Pick<NumberRange, 'min' | 'max'>,
  digits = 2,
  absolute = false,
): string {
  const a = absolute ? Math.abs(range.min) : range.min
  const b = absolute ? Math.abs(range.max) : range.max
  const low = Math.min(a, b).toFixed(digits)
  const high = Math.max(a, b).toFixed(digits)
  return low === high ? low : `${low}–${high}`
}

export function formatSigned(value: number, digits = 2): string {
  const rounded = Number(value.toFixed(digits))
  if (rounded === 0) return (0).toFixed(digits)
  const sign = rounded > 0 ? '+' : '−'
  return `${sign}${Math.abs(rounded).toFixed(digits)}`
}

export function formatInt(value: number): string {
  return new Intl.NumberFormat('zh-CN').format(value)
}

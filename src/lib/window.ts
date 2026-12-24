import holidayData from './holidays.json' with { type: 'json' }

const HOLIDAYS = new Set(holidayData.holidays)
const MAKEUPS = new Set(holidayData.makeups)
const CONFIGURED_YEARS = new Set(
  [...HOLIDAYS, ...MAKEUPS].map((date) => Number(date.slice(0, 4))),
)
const DAY_MS = 86_400_000

/** 成品油调价周期：每 10 个工作日一个窗口。 */
export const TOTAL_WORKDAYS = 10

export type DueTag = '今天' | '明天' | '后天'

export type CountdownParts = {
  days: number
  hours: number
  minutes: number
  seconds: number
}

export type WindowClock = {
  remainingMs: number
  passed: boolean
}

export type ShanghaiParts = {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  date: string
  time: string
}

const SHANGHAI_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const pad2 = (value: number) => String(value).padStart(2, '0')

/** 北京时间的年月日时分（页面与测算共用的唯一时钟口径）。 */
export function getShanghaiParts(now: Date = new Date()): ShanghaiParts {
  const parts = SHANGHAI_FORMATTER.formatToParts(now)
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0)
  const year = read('year')
  const month = read('month')
  const day = read('day')
  const hour = read('hour')
  const minute = read('minute')
  return {
    year,
    month,
    day,
    hour,
    minute,
    date: `${year}-${pad2(month)}-${pad2(day)}`,
    time: `${pad2(hour)}:${pad2(minute)}`,
  }
}

/** 北京时间 `YYYY-MM-DD HH:mm`。 */
export function formatShanghaiDateTime(date: Date = new Date()): string {
  const parts = getShanghaiParts(date)
  return `${parts.date} ${parts.time}`
}

export function formatShanghaiMonthDay(date: string): string {
  const [, month, day] = date.split('-')
  return `${Number(month)}月${Number(day)}日`
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export function isWorkday(date: string): boolean {
  if (HOLIDAYS.has(date)) return false
  if (MAKEUPS.has(date)) return true
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  return weekday >= 1 && weekday <= 5
}

/** 指定日期区间（含首尾）内没有配置任何节假日/调休安排的年份。 */
export function getUnconfiguredHolidayYears(fromDate: string, toDate: string): number[] {
  if (toDate < fromDate) return []
  const years: number[] = []
  for (let year = Number(fromDate.slice(0, 4)); year <= Number(toDate.slice(0, 4)); year += 1) {
    if (!CONFIGURED_YEARS.has(year)) years.push(year)
  }
  return years
}

/** 返回 (afterExclusive, toInclusive] 区间内的全部工作日。 */
export function workdaysBetween(afterExclusive: string, toInclusive: string): string[] {
  const dates: string[] = []
  if (toInclusive <= afterExclusive) return dates
  for (let date = addDays(afterExclusive, 1); date <= toInclusive; date = addDays(date, 1)) {
    if (isWorkday(date)) dates.push(date)
  }
  return dates
}

/** 返回截止 endInclusive（含）的最近 count 个工作日，按时间升序。 */
export function lastWorkdays(endInclusive: string, count: number): string[] {
  const dates: string[] = []
  for (let date = endInclusive; dates.length < count; date = addDays(date, -1)) {
    if (isWorkday(date)) dates.unshift(date)
  }
  return dates
}

/** 返回 afterExclusive 之后的第 count 个工作日。 */
export function addWorkdays(afterExclusive: string, count: number): string {
  let found = 0
  for (let date = addDays(afterExclusive, 1); ; date = addDays(date, 1)) {
    if (!isWorkday(date)) continue
    found += 1
    if (found === count) return date
  }
}

/** 公告日 D 的 24:00（北京时间）对应 UTC ISO；即 D 日 16:00Z。 */
export function endOfShanghaiDayISO(date: string): string {
  return `${date}T16:00:00.000Z`
}

/** 到下次调价窗口的剩余时间与是否已过点。 */
export function getWindowClock(
  nextISO: string | null | undefined,
  nowMs: number,
): WindowClock | null {
  if (!nextISO) return null
  const target = Date.parse(nextISO)
  if (!Number.isFinite(target)) return null
  const rawRemaining = target - nowMs
  return { remainingMs: Math.max(0, rawRemaining), passed: rawRemaining <= 0 }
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
  const parts = getShanghaiParts(new Date(ms))
  return Date.UTC(parts.year, parts.month - 1, parts.day)
}

/** 调价窗口临近时给出「今天 / 明天 / 后天」标。 */
export function getDueTag(
  nextISO: string | null | undefined,
  nowMs: number,
): DueTag | null {
  if (!nextISO) return null
  const target = Date.parse(nextISO)
  if (!Number.isFinite(target) || target <= nowMs) return null
  const diffDays = Math.round((shanghaiDayStart(target) - shanghaiDayStart(nowMs)) / DAY_MS)
  if (diffDays === 0) return '今天'
  if (diffDays === 1) return '明天'
  if (diffDays === 2) return '后天'
  return null
}

/** 本轮 10 个工作日周期的真实进度（0–1）；没有预测时返回 null。 */
export function getWindowProgress(
  trend: { elapsedWorkdays: number; totalWorkdays: number } | null | undefined,
): number | null {
  if (!trend || !Number.isFinite(trend.elapsedWorkdays) || !trend.totalWorkdays) return null
  return Math.min(1, Math.max(0, trend.elapsedWorkdays / trend.totalWorkdays))
}

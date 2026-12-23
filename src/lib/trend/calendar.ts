import holidayData from './holidays.json' with { type: 'json' }

const HOLIDAYS = new Set(holidayData.holidays)
const MAKEUPS = new Set(holidayData.makeups)

const SHANGHAI_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export type ShanghaiParts = {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  date: string
  time: string
}

export function getShanghaiParts(now: Date = new Date()): ShanghaiParts {
  const parts = SHANGHAI_FORMATTER.formatToParts(now)
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0)
  const year = read('year')
  const month = read('month')
  const day = read('day')
  const hour = read('hour')
  const minute = read('minute')
  const pad = (value: number) => String(value).padStart(2, '0')
  return {
    year,
    month,
    day,
    hour,
    minute,
    date: `${year}-${pad(month)}-${pad(day)}`,
    time: `${pad(hour)}:${pad(minute)}`,
  }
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

export function formatShanghaiMonthDay(date: string): string {
  const [, month, day] = date.split('-')
  return `${Number(month)}月${Number(day)}日`
}

export const DAY_MS = 86_400_000

export function shanghai(localDateTime) {
  return Date.parse(`${localDateTime}+08:00`)
}

/** 从 startExclusive 之后取 count 个周一至周五日期（测试区间避开法定节假日）。 */
export function weekdaysAfter(startExclusive, count) {
  const dates = []
  const cursor = new Date(`${startExclusive}T00:00:00Z`)
  while (dates.length < count) {
    cursor.setUTCDate(cursor.getUTCDate() + 1)
    const weekday = cursor.getUTCDay()
    if (weekday >= 1 && weekday <= 5) dates.push(cursor.toISOString().slice(0, 10))
  }
  return dates
}

/** 生成覆盖公告日当年与次年每个周一至周五的三源日 K，公告日前用 before、之后用 after。 */
export function seriesAround(officialDate, before, after) {
  const dates = []
  const startYear = Number(officialDate.slice(0, 4))
  for (let date = `${startYear}-01-01`; date <= `${startYear + 1}-12-31`; date = nextDate(date)) {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
    if (weekday >= 1 && weekday <= 5) dates.push(date)
  }
  return {
    brent: dates.map((date) => ({ date, close: date <= officialDate ? before.brent : after.brent })),
    wti: dates.map((date) => ({ date, close: date <= officialDate ? before.wti : after.wti })),
    sc: dates.map((date) => ({ date, close: date <= officialDate ? before.sc : after.sc })),
  }
}

function nextDate(date) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + 1)
  return value.toISOString().slice(0, 10)
}

export function liveQuotes(today, brent, wti) {
  const citedAtMs = Date.parse(`${today}T11:30:00+08:00`)
  return {
    brent: { price: brent, date: today, time: '11:30:00', citedAtMs },
    wti: { price: wti, date: today, time: '11:30:00', citedAtMs },
  }
}

export function normalAnnouncement(overrides = {}) {
  return {
    date: '2026-12-10',
    effectiveISO: '2026-12-10T16:00:00.000Z',
    title: '国内成品油价格按机制下调',
    url: 'https://www.ndrc.gov.cn/xwdt/xwfb/t20261210.html',
    kind: 'normal',
    mechanismGasPerTon: -100,
    mechanismDieselPerTon: -95,
    actualGasPerTon: -100,
    actualDieselPerTon: -95,
    controlled: false,
    recent: [{ date: '2026-12-10', title: '国内成品油价格按机制下调', controlled: false }],
    ...overrides,
  }
}

export function marketFixture({ officialDate = '2026-12-10', before, after, today, live, stale = false }) {
  return {
    quotes: liveQuotes(today, live.brent, live.wti),
    series: seriesAround(officialDate, before, after),
    stale,
    fetchedAtMs: Date.parse(`${today}T11:30:00+08:00`),
  }
}

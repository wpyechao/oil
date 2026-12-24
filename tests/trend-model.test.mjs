import test from 'node:test'
import assert from 'node:assert/strict'
import { computeTrend, THRESHOLD_PER_TON } from '../src/lib/trend/model.ts'
import {
  marketFixture,
  normalAnnouncement,
  shanghai,
} from './fixtures.mjs'

const downMarket = (today, extra = {}) =>
  marketFixture({
    before: { brent: 70, wti: 70, sc: 500 },
    after: { brent: 65, wti: 65, sc: 470 },
    today,
    live: { brent: 65, wti: 65 },
    ...extra,
  })

test('官方公告当日 24:00 前展示官方结果，无需行情', () => {
  const nowMs = shanghai('2026-12-10T10:00:00')
  const trend = computeTrend({ official: normalAnnouncement(), nowMs })
  assert.ok(trend)
  assert.equal(trend.status, 'official')
  assert.equal(trend.gas.direction, 'down')
  assert.equal(trend.gas.changePerTon, 100)
  assert.equal(trend.diesel.changePerTon, 95)
  assert.equal(trend.confidence, 100)
  assert.equal(trend.confidenceFactors.length, 0)
  assert.equal(trend.nextISO, '2026-12-10T16:00:00.000Z')
  assert.equal(trend.nextLabel, '12月10日 24:00')
  assert.ok(Math.abs(trend.literByGrade['95'].point * 1360 - 100) < 1)
  assert.ok(Math.abs(trend.literByGrade['0'].point * 1176 - 95) < 1)
})

test('官方公告搁浅：各标号归零', () => {
  const official = normalAnnouncement({
    kind: 'flat',
    title: '国内成品油价格按机制不作调整',
    mechanismGasPerTon: 0,
    mechanismDieselPerTon: 0,
    actualGasPerTon: 0,
    actualDieselPerTon: 0,
  })
  const trend = computeTrend({ official, nowMs: shanghai('2026-12-10T10:00:00') })
  assert.ok(trend)
  assert.equal(trend.status, 'official')
  assert.equal(trend.gas.direction, 'flat')
  assert.equal(trend.gas.changePerTon, 0)
  assert.equal(trend.gas.perTonMin, 0)
  assert.equal(trend.gas.perTonMax, 0)
  for (const change of Object.values(trend.literByGrade)) {
    assert.deepEqual(change, { point: 0, min: 0, max: 0 })
  }
  assert.equal(trend.confidence, 100)
})

test('官方调控公告：保留机制应调与实际调控结果', () => {
  const official = normalAnnouncement({
    kind: 'controlled',
    controlled: true,
    title: '国内成品油价格按机制上调 调控后实际上调',
    mechanismGasPerTon: 880,
    mechanismDieselPerTon: 845,
    actualGasPerTon: 400,
    actualDieselPerTon: 390,
    recent: [{ date: '2026-12-10', title: '国内成品油价格按机制上调 调控后实际上调', controlled: true }],
  })
  const trend = computeTrend({ official, nowMs: shanghai('2026-12-10T10:00:00') })
  assert.ok(trend)
  assert.equal(trend.status, 'official')
  assert.equal(trend.official?.kind, 'controlled')
  assert.equal(trend.official?.mechanismGasPerTon, 880)
  assert.equal(trend.official?.mechanismDieselPerTon, 845)
  assert.equal(trend.official?.actualGasPerTon, 400)
  assert.equal(trend.official?.actualDieselPerTon, 390)
  assert.equal(trend.gas.direction, 'up')
  assert.equal(trend.gas.changePerTon, 400)
  assert.equal(trend.diesel.changePerTon, 390)
  assert.equal(trend.confidence, 100)
})

test('预测：周期第 9/10 个工作日按三源移动均价测算', () => {
  const nowMs = shanghai('2026-12-23T19:00:00')
  const trend = computeTrend({ official: normalAnnouncement(), market: downMarket('2026-12-23'), nowMs })
  assert.ok(trend)
  assert.equal(trend.status, 'forecast')
  assert.equal(trend.elapsedWorkdays, 9)
  assert.equal(trend.totalWorkdays, 10)
  assert.equal(trend.nextLabel, '12月24日 24:00')
  assert.equal(trend.nextISO, '2026-12-24T16:00:00.000Z')
  assert.equal(trend.gas.direction, 'down')
  assert.ok(trend.gas.changePerTon > 250 && trend.gas.changePerTon < 320, `changePerTon=${trend.gas.changePerTon}`)
  assert.equal(trend.confidence, 92)
  assert.equal(trend.confidenceFactors.length, 6)
  assert.equal(trend.confidenceFactors.find((item) => item.key === 'data')?.note, '3/3 路行情可用，2 路为实时报价')
  assert.equal(trend.confidenceFactors.find((item) => item.key === 'calendar')?.score, 100)
  assert.equal(trend.confidenceFactors.find((item) => item.key === 'calendar')?.note, '本轮窗口年份节假日已配置')
  assert.equal(trend.missingHolidayYears, undefined)
  assert.ok(trend.confidenceSummary.startsWith('置信度 92%：'))
  assert.ok(trend.gas.perTonMin <= trend.gas.changePerTon && trend.gas.changePerTon <= trend.gas.perTonMax)
  assert.ok(trend.literByGrade['95'].min <= trend.literByGrade['95'].point)
  assert.ok(trend.literByGrade['95'].point <= trend.literByGrade['95'].max)
  assert.ok(Math.abs(trend.literByGrade['95'].point * 1360 - trend.gas.changePerTon) < 1)
  assert.ok(Math.abs(trend.literByGrade['0'].point * 1176 - trend.diesel.changePerTon) < 1)
  assert.equal(trend.asOfLabel, '12月23日 11:30')
  assert.equal(trend.stale, false)
})

test('预测：窗口日 10/10 与周末截断', () => {
  const windowDay = computeTrend({
    official: normalAnnouncement(),
    market: downMarket('2026-12-24'),
    nowMs: shanghai('2026-12-24T10:00:00'),
  })
  assert.ok(windowDay)
  assert.equal(windowDay.status, 'forecast')
  assert.equal(windowDay.elapsedWorkdays, 10)
  assert.equal(windowDay.nextLabel, '12月24日 24:00')
  assert.equal(windowDay.confidence, 92)

  const weekend = computeTrend({
    official: normalAnnouncement(),
    market: downMarket('2026-12-26'),
    nowMs: shanghai('2026-12-26T10:00:00'),
  })
  assert.ok(weekend)
  assert.equal(weekend.status, 'forecast')
  assert.equal(weekend.elapsedWorkdays, 10)
  assert.equal(weekend.nextLabel, '12月24日 24:00')
})

test('预测：变化不足 50 元/吨阈值时搁浅归零', () => {
  const market = marketFixture({
    before: { brent: 70, wti: 70, sc: 500 },
    after: { brent: 69.5, wti: 69.5, sc: 497 },
    today: '2026-12-23',
    live: { brent: 69.5, wti: 69.5 },
  })
  const trend = computeTrend({ official: normalAnnouncement(), market, nowMs: shanghai('2026-12-23T19:00:00') })
  assert.ok(trend)
  assert.equal(trend.gas.direction, 'flat')
  assert.equal(trend.gas.changePerTon, 0)
  assert.equal(trend.gas.perTonMin, 0)
  assert.equal(trend.gas.perTonMax, 0)
  for (const change of Object.values(trend.literByGrade)) {
    assert.deepEqual(change, { point: 0, min: 0, max: 0 })
  }
  assert.ok(THRESHOLD_PER_TON === 50)
})

test('预测：政策稳定因子影响置信度上限', () => {
  const controlledLast = normalAnnouncement({
    kind: 'controlled',
    controlled: true,
    recent: [{ date: '2026-12-10', title: '国内成品油价格按机制上调 调控', controlled: true }],
  })
  const trend = computeTrend({
    official: controlledLast,
    market: downMarket('2026-12-23'),
    nowMs: shanghai('2026-12-23T19:00:00'),
  })
  assert.ok(trend)
  assert.ok(trend.confidence <= 60)
  assert.equal(trend.confidenceFactors.find((item) => item.key === 'policy')?.score, 25)
  assert.equal(trend.confidenceFactors.find((item) => item.key === 'policy')?.note, '上一轮官方公告实施调控')

  const recentControlled = normalAnnouncement({
    recent: [
      { date: '2026-12-10', title: '国内成品油价格按机制下调', controlled: false },
      { date: '2026-11-26', title: '国内成品油价格按机制上调 调控', controlled: true },
    ],
  })
  const trend2 = computeTrend({
    official: recentControlled,
    market: downMarket('2026-12-23'),
    nowMs: shanghai('2026-12-23T19:00:00'),
  })
  assert.ok(trend2)
  assert.ok(trend2.confidence <= 78)
  assert.equal(trend2.confidenceFactors.find((item) => item.key === 'policy')?.score, 55)
})

test('预测：布伦特触及 130 美元边界时置信度封顶 45', () => {
  const trend = computeTrend({
    official: normalAnnouncement(),
    market: downMarket('2026-12-23', { live: { brent: 135, wti: 65 } }),
    nowMs: shanghai('2026-12-23T19:00:00'),
  })
  assert.ok(trend)
  assert.ok(trend.confidence <= 45)
  assert.equal(trend.confidenceFactors.find((item) => item.key === 'policy')?.score, 10)
  assert.equal(trend.confidenceFactors.find((item) => item.key === 'policy')?.note, '油价触及 40/130 美元调控边界')
})

test('预测：行情降级时标 stale 且置信度封顶 60', () => {
  const trend = computeTrend({
    official: normalAnnouncement(),
    market: downMarket('2026-12-23', { stale: true }),
    nowMs: shanghai('2026-12-23T19:00:00'),
  })
  assert.ok(trend)
  assert.equal(trend.stale, true)
  assert.ok(trend.confidence <= 60)
  assert.ok(trend.confidenceFactors.find((item) => item.key === 'data')?.note.includes('（存在降级源）'))
})

test('预测：生效后缺少行情或无可锚定数据时返回 null', () => {
  const nowMs = shanghai('2026-12-23T19:00:00')
  assert.equal(computeTrend({ official: normalAnnouncement(), nowMs }), null)
  const emptyMarket = { quotes: {}, series: {}, stale: false, fetchedAtMs: nowMs }
  assert.equal(computeTrend({ official: normalAnnouncement(), market: emptyMarket, nowMs }), null)
})

test('节假日与调休上班日计入 10 个工作日窗口', () => {
  const official = normalAnnouncement({ date: '2026-09-30', effectiveISO: '2026-09-30T16:00:00.000Z' })
  const market = marketFixture({
    officialDate: '2026-09-30',
    before: { brent: 70, wti: 70, sc: 500 },
    after: { brent: 65, wti: 65, sc: 470 },
    today: '2026-10-15',
    live: { brent: 65, wti: 65 },
  })
  const trend = computeTrend({ official, market, nowMs: shanghai('2026-10-15T19:00:00') })
  assert.ok(trend)
  // 10/1–10/7 休市，10/10（周六）调休上班：10/8、10/9、10/10、10/12–10/15 共 7 个工作日；
  // 第 10 个工作日落在 10/20。
  assert.equal(trend.elapsedWorkdays, 7)
  assert.equal(trend.nextLabel, '10月20日 24:00')
  assert.equal(trend.nextISO, '2026-10-20T16:00:00.000Z')
})

test('2028 年节假日未配置：置信度下调并带出提醒', () => {
  const official = normalAnnouncement({
    date: '2027-12-23',
    effectiveISO: '2027-12-23T16:00:00.000Z',
  })
  const market = marketFixture({
    officialDate: '2027-12-23',
    before: { brent: 70, wti: 70, sc: 500 },
    after: { brent: 65, wti: 65, sc: 470 },
    today: '2028-01-04',
    live: { brent: 65, wti: 65 },
  })
  const trend = computeTrend({ official, market, nowMs: shanghai('2028-01-04T19:00:00') })
  assert.ok(trend)
  assert.equal(trend.nextLabel, '1月6日 24:00')
  assert.equal(trend.elapsedWorkdays, 8)
  assert.deepEqual(trend.missingHolidayYears, [2028])
  assert.equal(trend.confidence, 60)
  const calendar = trend.confidenceFactors.find((item) => item.key === 'calendar')
  assert.equal(calendar?.score, 20)
  assert.equal(calendar?.weight, 5)
  assert.equal(calendar?.note, '2028 年节假日未配置，工作日按周一至周五近似')
  assert.ok(trend.confidenceSummary.includes('2028 年节假日未配置'))

  const configured = computeTrend({
    official: normalAnnouncement({ date: '2027-12-09', effectiveISO: '2027-12-09T16:00:00.000Z' }),
    market: marketFixture({
      officialDate: '2027-12-09',
      before: { brent: 70, wti: 70, sc: 500 },
      after: { brent: 65, wti: 65, sc: 470 },
      today: '2027-12-22',
      live: { brent: 65, wti: 65 },
    }),
    nowMs: shanghai('2027-12-22T19:00:00'),
  })
  assert.ok(configured)
  assert.equal(configured.nextLabel, '12月23日 24:00')
  assert.equal(configured.missingHolidayYears, undefined)
  assert.equal(configured.confidence, 92)
})

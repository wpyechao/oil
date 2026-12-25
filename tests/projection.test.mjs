import test from 'node:test'
import assert from 'node:assert/strict'
import { projectGrade } from '../src/lib/trend/projection.ts'

function forecastTrend(overrides = {}) {
  return {
    nextLabel: '12月24日 24:00',
    nextISO: '2026-12-24T16:00:00.000Z',
    gas: { direction: 'down', changePerTon: 257, perTonMin: 182, perTonMax: 332 },
    diesel: { direction: 'down', changePerTon: 245, perTonMin: 175, perTonMax: 318 },
    literByGrade: {
      '92': { point: 0.185, min: 0.131, max: 0.239 },
      '95': { point: 0.189, min: 0.134, max: 0.244 },
      '98': { point: 0.193, min: 0.137, max: 0.25 },
      '0': { point: 0.208, min: 0.149, max: 0.27 },
    },
    status: 'forecast',
    confidence: 92,
    confidenceFactors: [],
    confidenceSummary: '置信度 92%：摘要',
    asOf: '2026-12-23T11:16:00.000Z',
    asOfLabel: '12月23日 19:16',
    elapsedWorkdays: 9,
    totalWorkdays: 10,
    stale: false,
    ...overrides,
  }
}

test('预测态：95# 用汽油口径，0# 用柴油口径', () => {
  const trend = forecastTrend()
  const gasView = projectGrade(trend, '95')
  assert.equal(gasView.direction, 'down')
  assert.equal(gasView.directionLabel, '下调')
  assert.equal(gasView.headline, '预计下调')
  assert.equal(gasView.caption, '预计下调 0.19 元/L')
  assert.deepEqual(gasView.perLiter, trend.literByGrade['95'])
  assert.deepEqual(gasView.perTon, { point: 257, min: 182, max: 332 })
  assert.equal(gasView.perTonText, '约 257 元/吨')
  assert.equal(gasView.asOfText, '行情截至 12月23日 19:16 · 第 9/10 个工作日')
  assert.ok(gasView.info.includes('基于布伦特、WTI、上海原油实时行情与 10 个工作日调价机制测算'))
  assert.equal(gasView.confidence, 92)
  assert.equal(gasView.calendarWarning, null)

  const dieselView = projectGrade(trend, '0')
  assert.equal(dieselView.headline, '预计下调')
  assert.equal(dieselView.caption, '预计下调 0.21 元/L')
  assert.equal(dieselView.perTonText, '约 245 元/吨')
  assert.deepEqual(dieselView.perLiter, trend.literByGrade['0'])
})

test('预测态：搁浅与缓存降级文案', () => {
  const flat = forecastTrend({
    gas: { direction: 'flat', changePerTon: 0, perTonMin: 0, perTonMax: 0 },
    diesel: { direction: 'flat', changePerTon: 0, perTonMin: 0, perTonMax: 0 },
    literByGrade: {
      '92': { point: 0, min: 0, max: 0 },
      '95': { point: 0, min: 0, max: 0 },
      '98': { point: 0, min: 0, max: 0 },
      '0': { point: 0, min: 0, max: 0 },
    },
  })
  const flatView = projectGrade(flat, '95')
  assert.equal(flatView.direction, 'flat')
  assert.equal(flatView.headline, '预计搁浅')
  assert.equal(flatView.caption, '搁浅')
  assert.equal(flatView.perTonText, '未达 50 元/吨调整线')

  const staleView = projectGrade(forecastTrend({ stale: true }), '95')
  assert.equal(staleView.stale, true)
  assert.ok(staleView.info.endsWith('当前为缓存降级数据。'))
})

test('预测态：节假日未配置给出置信度提醒并透传年份', () => {
  const view = projectGrade(forecastTrend({ missingHolidayYears: [2028] }), '95')
  assert.equal(view.calendarWarning, '2028 年节假日未配置，工作日按周一至周五估算，置信度已下调')
  const multi = projectGrade(forecastTrend({ missingHolidayYears: [2028, 2029] }), '0')
  assert.equal(multi.calendarWarning, '2028 年、2029 年节假日未配置，工作日按周一至周五估算，置信度已下调')
})

test('官方态：正常、搁浅、调控三种口径', () => {
  const normal = forecastTrend({
    status: 'official',
    asOfLabel: '12月10日 官方公告',
    elapsedWorkdays: 10,
    gas: { direction: 'down', changePerTon: 100, perTonMin: 100, perTonMax: 100 },
    diesel: { direction: 'down', changePerTon: 95, perTonMin: 95, perTonMax: 95 },
    literByGrade: {
      '92': { point: 0.072, min: 0.072, max: 0.072 },
      '95': { point: 0.074, min: 0.074, max: 0.074 },
      '98': { point: 0.075, min: 0.075, max: 0.075 },
      '0': { point: 0.081, min: 0.081, max: 0.081 },
    },
    official: {
      date: '2026-12-10',
      url: 'https://www.ndrc.gov.cn/xwdt/xwfb/t20261210.html',
      kind: 'normal',
      mechanismGasPerTon: -100,
      mechanismDieselPerTon: -95,
      actualGasPerTon: -100,
      actualDieselPerTon: -95,
    },
  })
  const normalView = projectGrade(normal, '95')
  assert.equal(normalView.headline, '官方下调')
  assert.equal(normalView.caption, '官方下调 0.07 元/L')
  assert.equal(normalView.perTonText, '官方 100 元/吨')
  assert.equal(normalView.asOfText, '12月10日 官方公告')
  assert.equal(
    normalView.info,
    '官方公告（2026-12-10）：汽、柴油每吨分别下调 100 元、95 元；折合每升按标号密度换算。',
  )

  const flat = forecastTrend({
    status: 'official',
    asOfLabel: '12月10日 官方公告',
    gas: { direction: 'flat', changePerTon: 0, perTonMin: 0, perTonMax: 0 },
    diesel: { direction: 'flat', changePerTon: 0, perTonMin: 0, perTonMax: 0 },
    official: {
      date: '2026-12-10',
      url: 'https://www.ndrc.gov.cn/xwdt/xwfb/t20261210.html',
      kind: 'flat',
      mechanismGasPerTon: 0,
      mechanismDieselPerTon: 0,
      actualGasPerTon: 0,
      actualDieselPerTon: 0,
    },
  })
  assert.equal(projectGrade(flat, '95').headline, '官方搁浅')
  assert.equal(projectGrade(flat, '95').caption, '官方搁浅')
  assert.equal(projectGrade(flat, '95').perTonText, '本次不作调整')
  assert.equal(projectGrade(flat, '95').info, '官方公告（2026-12-10）：本次汽、柴油价格不作调整。')

  const controlled = forecastTrend({
    status: 'official',
    asOfLabel: '12月10日 官方公告',
    official: {
      date: '2026-12-10',
      url: 'https://www.ndrc.gov.cn/xwdt/xwfb/t20261210.html',
      kind: 'controlled',
      mechanismGasPerTon: 880,
      mechanismDieselPerTon: 845,
      actualGasPerTon: 400,
      actualDieselPerTon: 390,
    },
  })
  assert.equal(
    projectGrade(controlled, '95').info,
    '官方公告（2026-12-10）：按机制应上调 880 元/吨，调控后实际上调 400 元/吨（柴油 390 元/吨）；折合每升为估算区间。',
  )
})

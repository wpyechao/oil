import test from 'node:test'
import assert from 'node:assert/strict'
import { AVG_FUEL_PER_100KM, getCostImpact, pickGradePrice, rangeToKm } from '../src/lib/calc.ts'
import { formatInt, formatRange, formatSigned } from '../src/lib/format.ts'
import { projectGrade } from '../src/lib/trend/projection.ts'

const trend = {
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
  confidenceSummary: '摘要',
  asOf: '2026-12-23T11:16:00.000Z',
  asOfLabel: '12月23日 19:16',
  elapsedWorkdays: 9,
  totalWorkdays: 10,
}

test('影响测算：降价时 50L 少花、200 元多加、续航多跑', () => {
  const view = projectGrade(trend, '95')
  const impact = getCostImpact(view, 8.49)
  assert.ok(impact)
  assert.equal(impact.direction, 'down')
  assert.equal(impact.perLiter.min, -0.244)
  assert.equal(impact.perLiter.max, -0.134)
  assert.equal(formatRange(impact.cost50, 2, true), '6.70–12.20')
  const km = rangeToKm(impact.liters200Change)
  assert.ok(km.max > km.min && km.min > 0)
  assert.equal(AVG_FUEL_PER_100KM, 7.8)
  assert.ok(Math.abs(km.max - impact.liters200Change.max * (100 / 7.8)) < 1e-9)
})

test('影响测算：柴油走柴油口径，搁浅全部归零', () => {
  const diesel = getCostImpact(projectGrade(trend, '0'), 7.67)
  assert.ok(diesel)
  assert.equal(diesel.perLiter.min, -0.27)
  assert.equal(diesel.perLiter.max, -0.149)

  const flatTrend = {
    ...trend,
    gas: { direction: 'flat', changePerTon: 0, perTonMin: 0, perTonMax: 0 },
    diesel: { direction: 'flat', changePerTon: 0, perTonMin: 0, perTonMax: 0 },
    literByGrade: {
      '92': { point: 0, min: 0, max: 0 },
      '95': { point: 0, min: 0, max: 0 },
      '98': { point: 0, min: 0, max: 0 },
      '0': { point: 0, min: 0, max: 0 },
    },
  }
  const flat = getCostImpact(projectGrade(flatTrend, '95'), 8.49)
  assert.ok(flat)
  assert.equal(flat.direction, 'flat')
  assert.deepEqual(flat.cost50, { min: 0, max: 0, mid: 0 })
  assert.equal(flat.liters200After.min, flat.liters200Now)
})

test('影响测算：缺投影或价格非法返回 null，signed 格式带符号', () => {
  assert.equal(getCostImpact(null, 8.49), null)
  assert.equal(getCostImpact(projectGrade(trend, '95'), 0), null)
  assert.equal(formatRange({ min: 0.1, max: 0.2 }), '0.10–0.20')
  assert.equal(formatRange({ min: 0.1, max: 0.1 }), '0.10')
  assert.equal(formatSigned(12.5), '+12.50')
  assert.equal(formatSigned(-3), '−3.00')
  assert.equal(formatInt(1234), '1,234')
  assert.equal(
    pickGradePrice(
      { provinces: [{ name: '浙江', prices: { '92': 7.99, '95': 8.49, '98': 9.99, '0': 7.67 } }] },
      '浙江',
      '95',
    ),
    8.49,
  )
})

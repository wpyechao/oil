import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PTR_HOLD,
  PTR_MAX,
  PTR_THRESHOLD,
  getPullDistance,
} from '../src/lib/pull-refresh.ts'

test('下拉刷新：负值与非法输入归零', () => {
  assert.equal(getPullDistance(0), 0)
  assert.equal(getPullDistance(-40), 0)
  assert.equal(getPullDistance(Number.NaN), 0)
  assert.equal(getPullDistance(Number.POSITIVE_INFINITY), 0)
})

test('下拉刷新：阻尼单调递增且不会超过上限', () => {
  let previous = 0
  for (const raw of [12, 40, 80, 120, 200, 400, 2000]) {
    const next = getPullDistance(raw)
    assert.ok(next > previous, `${raw} 应比上一档更远`)
    assert.ok(next < PTR_MAX, `${raw} 不应达到上限`)
    previous = next
  }
  assert.ok(Math.abs(getPullDistance(120) - PTR_THRESHOLD) < 1.5)
  assert.ok(PTR_HOLD < PTR_THRESHOLD)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addWorkdays,
  endOfShanghaiDayISO,
  formatShanghaiDateTime,
  formatShanghaiMonthDay,
  getDueTag,
  getUnconfiguredHolidayYears,
  getShanghaiParts,
  getWindowClock,
  getWindowProgress,
  isWorkday,
  lastWorkdays,
  splitRemaining,
  workdaysBetween,
} from '../src/lib/window.ts'
import { shanghai } from './fixtures.mjs'

test('上海时钟与格式化', () => {
  const instant = new Date('2026-12-24T16:30:00Z')
  assert.deepEqual(getShanghaiParts(instant), {
    year: 2026,
    month: 12,
    day: 25,
    hour: 0,
    minute: 30,
    date: '2026-12-25',
    time: '00:30',
  })
  assert.equal(formatShanghaiDateTime(instant), '2026-12-25 00:30')
  assert.equal(formatShanghaiMonthDay('2026-12-24'), '12月24日')
  assert.equal(endOfShanghaiDayISO('2026-12-24'), '2026-12-24T16:00:00.000Z')
})

test('倒计时与拆秒', () => {
  const target = '2026-12-24T16:00:00.000Z'
  const nowMs = shanghai('2026-12-23T19:00:00')
  const clock = getWindowClock(target, nowMs)
  assert.ok(clock)
  assert.equal(clock.passed, false)
  assert.equal(clock.remainingMs, Date.parse(target) - nowMs)
  assert.deepEqual(splitRemaining(((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000 + 999), {
    days: 2,
    hours: 3,
    minutes: 4,
    seconds: 5,
  })
  assert.equal(getWindowClock(target, Date.parse(target))?.passed, true)
  assert.equal(getWindowClock(target, Date.parse(target))?.remainingMs, 0)
  assert.equal(getWindowClock(undefined, nowMs), null)
  assert.equal(getWindowClock('not-a-date', nowMs), null)
})

test('到点标：今天 / 明天 / 后天', () => {
  const windowISO = '2026-12-24T16:00:00.000Z'
  assert.equal(getDueTag(windowISO, shanghai('2026-12-21T12:00:00')), null)
  assert.equal(getDueTag(windowISO, shanghai('2026-12-22T12:00:00')), null)
  assert.equal(getDueTag(windowISO, shanghai('2026-12-23T23:59:59')), '后天')
  assert.equal(getDueTag(windowISO, shanghai('2026-12-24T10:00:00')), '明天')
  assert.equal(getDueTag(windowISO, shanghai('2026-12-24T23:59:59')), '明天')
  assert.equal(getDueTag(windowISO, shanghai('2026-12-25T00:00:00')), null)

  const dayWindow = '2026-12-24T15:59:59.000Z'
  assert.equal(getDueTag(dayWindow, shanghai('2026-12-24T10:00:00')), '今天')
})

test('工作日历：节假日、调休上班与 10 工作日窗口', () => {
  assert.equal(isWorkday('2026-10-01'), false)
  assert.equal(isWorkday('2026-10-10'), true)
  assert.equal(isWorkday('2026-10-11'), false)
  assert.equal(addWorkdays('2026-09-30', 10), '2026-10-20')
  assert.deepEqual(lastWorkdays('2026-10-20', 10), [
    '2026-10-08',
    '2026-10-09',
    '2026-10-10',
    '2026-10-12',
    '2026-10-13',
    '2026-10-14',
    '2026-10-15',
    '2026-10-16',
    '2026-10-19',
    '2026-10-20',
  ])
  assert.equal(workdaysBetween('2026-09-30', '2026-10-15').length, 7)
  assert.deepEqual(workdaysBetween('2026-10-15', '2026-10-15'), [])
})

test('节假日配置年份检查：2028 起未配置要报出来', () => {
  assert.deepEqual(getUnconfiguredHolidayYears('2027-12-10', '2027-12-23'), [])
  assert.deepEqual(getUnconfiguredHolidayYears('2027-12-10', '2028-01-06'), [2028])
  assert.deepEqual(getUnconfiguredHolidayYears('2028-01-03', '2029-02-01'), [2028, 2029])
  assert.deepEqual(getUnconfiguredHolidayYears('2028-01-03', '2027-01-03'), [])
})

test('周期进度只认工作日口径', () => {
  assert.equal(getWindowProgress({ elapsedWorkdays: 9, totalWorkdays: 10 }), 0.9)
  assert.equal(getWindowProgress({ elapsedWorkdays: 12, totalWorkdays: 10 }), 1)
  assert.equal(getWindowProgress({ elapsedWorkdays: -1, totalWorkdays: 10 }), 0)
  assert.equal(getWindowProgress(null), null)
  assert.equal(getWindowProgress({ elapsedWorkdays: 0, totalWorkdays: 0 }), null)
})

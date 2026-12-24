import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createSnapshot } from '../src/lib/snapshot.ts'

beforeEach(() => {
  delete globalThis.__oilSnapshots
})

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

test('TTL 内命中缓存，过期后重新加载', async () => {
  let calls = 0
  const snapshot = createSnapshot('ttl', {
    ttlMs: 1000,
    cooldownMs: 500,
    load: async ({ nowMs }) => {
      calls += 1
      return `v${calls}@${nowMs}`
    },
  })
  const first = await snapshot.get({ nowMs: 10_000 })
  const second = await snapshot.get({ nowMs: 10_500 })
  assert.equal(calls, 1)
  assert.deepEqual(first, { data: 'v1@10000', stale: false })
  assert.deepEqual(second, { data: 'v1@10000', stale: false })

  const third = await snapshot.get({ nowMs: 11_000 })
  assert.equal(calls, 2)
  assert.equal(third.data, 'v2@11000')
})

test('并发请求只有一个在飞，其余共享结果', async () => {
  let calls = 0
  const gate = deferred()
  const snapshot = createSnapshot('single-flight', {
    ttlMs: 1000,
    cooldownMs: 500,
    load: async () => {
      calls += 1
      await gate.promise
      return 'ok'
    },
  })
  const pending = [snapshot.get({ nowMs: 1 }), snapshot.get({ nowMs: 1 }), snapshot.get({ nowMs: 1 })]
  gate.resolve()
  const results = await Promise.all(pending)
  assert.equal(calls, 1)
  for (const result of results) assert.deepEqual(result, { data: 'ok', stale: false })
})

test('失败后进入冷却期，不再重打上游；冷却过后恢复重试', async () => {
  let calls = 0
  let fail = true
  const snapshot = createSnapshot('cooldown', {
    ttlMs: 1000,
    cooldownMs: 500,
    load: async () => {
      calls += 1
      if (fail) throw new Error('upstream down')
      return 'recovered'
    },
  })
  await assert.rejects(snapshot.get({ nowMs: 10_000 }), /upstream down/)
  await assert.rejects(snapshot.get({ nowMs: 10_100 }), /upstream down/)
  assert.equal(calls, 1)

  fail = false
  const recovered = await snapshot.get({ nowMs: 10_501 })
  assert.equal(calls, 2)
  assert.deepEqual(recovered, { data: 'recovered', stale: false })
})

test('失败时回退上次快照并套用降级策略，原快照不被污染', async () => {
  let calls = 0
  let fail = false
  const snapshot = createSnapshot('degrade', {
    ttlMs: 1000,
    cooldownMs: 500,
    load: async () => {
      calls += 1
      if (fail) throw new Error('down')
      return { value: calls, confidence: 92 }
    },
    degrade: (data) => ({ ...data, confidence: Math.min(data.confidence, 60), degraded: true }),
  })
  await snapshot.get({ nowMs: 10_000 })
  fail = true
  const stale = await snapshot.get({ nowMs: 12_000 })
  assert.deepEqual(stale, { data: { value: 1, confidence: 60, degraded: true }, stale: true })
  assert.equal(globalThis.__oilSnapshots.degrade.entry.data.confidence, 92)

  const duringCooldown = await snapshot.get({ nowMs: 12_100 })
  assert.equal(duringCooldown.data.degraded, true)
  assert.equal(calls, 2)
})

test('force 穿透 TTL 与冷却，且仍可回退旧快照', async () => {
  let calls = 0
  let fail = false
  const snapshot = createSnapshot('force', {
    ttlMs: 1000,
    cooldownMs: 500,
    load: async ({ force }) => {
      calls += 1
      if (fail) throw new Error(`down force=${force}`)
      return calls
    },
  })
  assert.equal((await snapshot.get({ nowMs: 10_000 })).data, 1)
  assert.equal((await snapshot.get({ nowMs: 10_000, force: true })).data, 2)

  fail = true
  const stale = await snapshot.get({ nowMs: 10_100, force: true })
  assert.deepEqual(stale, { data: 2, stale: true })
  assert.equal(calls, 3)

  // 冷却期内普通请求不重试，force 继续重试
  await snapshot.get({ nowMs: 10_200 })
  assert.equal(calls, 3)
  await snapshot.get({ nowMs: 10_200, force: true })
  assert.equal(calls, 4)
})

test('isDegraded 标记随缓存保留（部分失败命中也算 stale）', async () => {
  let calls = 0
  const snapshot = createSnapshot('partial', {
    ttlMs: 1000,
    cooldownMs: 500,
    isDegraded: (data) => data.partial,
    load: async () => {
      calls += 1
      return { value: calls, partial: true }
    },
  })
  assert.deepEqual(await snapshot.get({ nowMs: 10_000 }), {
    data: { value: 1, partial: true },
    stale: true,
  })
  assert.deepEqual(await snapshot.get({ nowMs: 10_500 }), {
    data: { value: 1, partial: true },
    stale: true,
  })
  assert.equal(calls, 1)
})

test('loader 能拿到上一次快照用于部分补齐', async () => {
  const snapshot = createSnapshot('previous', {
    ttlMs: 1000,
    cooldownMs: 500,
    load: async ({ previous }) => ({ values: [...(previous?.values ?? []), previous ? 'next' : 'first'] }),
  })
  const first = await snapshot.get({ nowMs: 10_000 })
  assert.deepEqual(first.data.values, ['first'])
  const second = await snapshot.get({ nowMs: 12_000 })
  assert.deepEqual(second.data.values, ['first', 'next'])
})

test('degrade 返回 null 或没有缓存时抛出原始错误', async () => {
  let fail = true
  const snapshot = createSnapshot('nodegrade', {
    ttlMs: 1000,
    cooldownMs: 500,
    load: async () => {
      if (fail) throw new Error('boom')
      return 'ok'
    },
    degrade: () => null,
  })
  await assert.rejects(snapshot.get({ nowMs: 10_000 }), /boom/)
  await assert.rejects(snapshot.get({ nowMs: 12_000 }), /boom/)
})

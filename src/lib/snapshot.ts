export type SnapshotResult<T> = {
  data: T
  stale: boolean
}

export type SnapshotLoaderContext<T> = {
  nowMs: number
  /** 上一次成功快照（可能是降级结果），供部分失败时补齐。 */
  previous: T | undefined
  force: boolean
}

export type SnapshotPolicy<T> = {
  /** 成功快照的新鲜期。 */
  ttlMs: number
  /** 上游失败后的冷却期，期间不再重试（force 可穿透）。 */
  cooldownMs: number
  load: (context: SnapshotLoaderContext<T>) => Promise<T>
  /** 结果自身带降级（如部分数据缺失），命中缓存时也标记 stale。 */
  isDegraded?: (data: T) => boolean
  /** 上游失败时把上次快照投影为降级结果；默认原样回退，返回 null 表示放弃回退。 */
  degrade?: (data: T) => T | null
}

export type Snapshot<T> = {
  get: (options?: { force?: boolean; nowMs?: number }) => Promise<SnapshotResult<T>>
}

type Entry<T> = {
  data: T
  fetchedAtMs: number
}

type Slot<T> = {
  entry?: Entry<T>
  failedAtMs?: number
  lastError?: unknown
  inflight?: Promise<SnapshotResult<T>>
}

type SnapshotGlobal = typeof globalThis & {
  __oilSnapshots?: Record<string, Slot<unknown>>
}

function slotFor<T>(name: string): Slot<T> {
  const g = globalThis as SnapshotGlobal
  const store = (g.__oilSnapshots ??= {})
  return (store[name] ??= {}) as Slot<T>
}

/**
 * 快照获取 module：把 TTL 缓存、失败冷却、并发单飞与 stale 回退收在一处。
 * 各数据源只提供 loader（怎么抓）与降级策略（失败/降级时长什么样）。
 */
export function createSnapshot<T>(name: string, policy: SnapshotPolicy<T>): Snapshot<T> {
  const degraded = (data: T) => policy.isDegraded?.(data) ?? false

  const fallback = (slot: Slot<T>): SnapshotResult<T> | null => {
    const cached = slot.entry
    if (!cached) return null
    const data = policy.degrade ? policy.degrade(cached.data) : cached.data
    if (data === null || data === undefined) return null
    return { data, stale: true }
  }

  async function get(options: { force?: boolean; nowMs?: number } = {}): Promise<SnapshotResult<T>> {
    const nowMs = options.nowMs ?? Date.now()
    const force = options.force === true
    const slot = slotFor<T>(name)
    const cached = slot.entry

    if (!force && cached && nowMs - cached.fetchedAtMs < policy.ttlMs) {
      return { data: cached.data, stale: degraded(cached.data) }
    }
    if (!force && slot.failedAtMs !== undefined && nowMs - slot.failedAtMs < policy.cooldownMs) {
      const staleResult = fallback(slot)
      if (staleResult) return staleResult
      throw slot.lastError ?? new Error(`${name} 快照暂不可用`)
    }
    if (slot.inflight) return slot.inflight

    const task = (async (): Promise<SnapshotResult<T>> => {
      try {
        const data = await policy.load({ nowMs, previous: cached?.data, force })
        slot.entry = { data, fetchedAtMs: nowMs }
        slot.failedAtMs = undefined
        slot.lastError = undefined
        return { data, stale: degraded(data) }
      } catch (error) {
        slot.failedAtMs = nowMs
        slot.lastError = error
        const staleResult = fallback(slot)
        if (staleResult) return staleResult
        throw error
      } finally {
        slot.inflight = undefined
      }
    })()
    slot.inflight = task
    return task
  }

  return { get }
}

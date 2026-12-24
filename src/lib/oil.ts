import { buildTrend } from '@/lib/trend'
import { retailSnapshot } from '@/lib/retail'
import { createSnapshot } from './snapshot'
import type { OilSnapshot, Trend } from './types'

const CACHE_TTL_MS = 30 * 60 * 1000
const FAILURE_COOLDOWN_MS = 5 * 60 * 1000

function degradeTrend(trend: Trend): Trend {
  if (trend.status === 'official') return { ...trend, stale: true }
  return { ...trend, stale: true, confidence: Math.min(trend.confidence, 60) }
}

const trendSnapshot = createSnapshot<Trend>('trend', {
  ttlMs: CACHE_TTL_MS,
  cooldownMs: FAILURE_COOLDOWN_MS,
  load: async ({ nowMs, force }) => {
    const trend = await buildTrend(nowMs, { force })
    if (!trend) throw new Error('调价预测暂不可用')
    return trend
  },
  degrade: degradeTrend,
})

/** 组合零售快照与趋势快照；零售失败向上抛，趋势失败回退上次趋势或 null。 */
export async function getOilSnapshot(options?: {
  force?: boolean
  forceTrend?: boolean
}): Promise<OilSnapshot> {
  const forceTrend = options?.forceTrend ?? options?.force ?? false
  const [retail, trend] = await Promise.all([
    retailSnapshot.get(),
    trendSnapshot
      .get({ force: forceTrend })
      .then((snapshot) => snapshot.data)
      .catch(() => null),
  ])
  return {
    ...retail.data,
    trend,
    stale: retail.stale || undefined,
  }
}

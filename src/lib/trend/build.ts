import { computeTrend } from './model'
import { getLatestOfficial } from './official'
import { getMarketData } from './market'
import type { Trend } from '../types'

/** 采集组合器：抓官方公告与原油行情，再交给纯测算 module。 */
export async function buildTrend(
  nowMs: number = Date.now(),
  options: { force?: boolean } = {},
): Promise<Trend | null> {
  const force = options.force === true
  const official = await getLatestOfficial(nowMs, force)
  if (!official) return null

  const effectiveMs = Date.parse(official.effectiveISO)
  const announcedToday = Number.isFinite(effectiveMs) && nowMs < effectiveMs
  if (announcedToday) return computeTrend({ official, nowMs })

  const market = await getMarketData(nowMs, force)
  return computeTrend({ official, market, nowMs })
}

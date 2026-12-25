import { formatInt } from '../format'
import type {
  ConfidenceFactor,
  FuelGrade,
  GradeChange,
  OfficialTrendMeta,
  Trend,
  TrendDirection,
} from '../types'

/**
 * 标号投影：吃一份趋势快照 + 一个油品标号，产出页面直接消费的方向、折合每升/每吨与文案。
 * 汽柴油分流、官方/预测/调控口径都只在这里写一遍。
 */

const DIRECTION_LABEL: Record<TrendDirection, string> = {
  up: '上调',
  down: '下调',
  flat: '搁浅',
}

export type GradeProjection = {
  grade: FuelGrade
  status: Trend['status']
  stale: boolean
  direction: TrendDirection
  /** 上调 / 下调 / 搁浅 */
  directionLabel: string
  /** 主视觉动词：官方下调 / 预计下调 / 预计搁浅 */
  headline: string
  /** 折合每升的点值与误差区间（正幅度） */
  perLiter: GradeChange
  /** 每吨的点值与误差区间（正幅度） */
  perTon: { point: number; min: number; max: number }
  /** 油品卡小字：预计下调 0.19 元/L、官方下调 0.21 元/L、搁浅、官方搁浅 */
  caption: string
  /** 主视觉下方：约 257 元/吨 / 官方 100 元/吨 */
  perTonText: string
  /** 行情截至 12月23日 19:16 · 第 9/10 个工作日 / 12月24日 官方公告 */
  asOfText: string
  /** InfoTip 口径说明 */
  info: string
  confidence: number
  confidenceSummary: string
  confidenceFactors: ConfidenceFactor[]
  /** 节假日日历缺失提醒（置信度旁展示）；不缺省为 null。 */
  calendarWarning: string | null
  official?: OfficialTrendMeta
  nextLabel: string
  nextISO: string
  elapsedWorkdays: number
  totalWorkdays: number
}

function describe(trend: Trend): string {
  if (trend.status === 'official' && trend.official) {
    const official = trend.official
    if (official.kind === 'controlled') {
      const mechanismDir = official.mechanismGasPerTon >= 0 ? '上调' : '下调'
      const actualDir = official.actualGasPerTon >= 0 ? '上调' : '下调'
      return `官方公告（${official.date}）：按机制应${mechanismDir} ${Math.abs(official.mechanismGasPerTon)} 元/吨，调控后实际${actualDir} ${Math.abs(official.actualGasPerTon)} 元/吨（柴油 ${Math.abs(official.actualDieselPerTon)} 元/吨）；折合每升为估算区间。`
    }
    if (official.kind === 'flat') {
      return `官方公告（${official.date}）：本次汽、柴油价格不作调整。`
    }
    const actualDir = official.actualGasPerTon >= 0 ? '上调' : '下调'
    return `官方公告（${official.date}）：汽、柴油每吨分别${actualDir} ${Math.abs(official.actualGasPerTon)} 元、${Math.abs(official.actualDieselPerTon)} 元；折合每升按标号密度换算。`
  }
  return `基于布伦特、WTI、上海原油实时行情与 10 个工作日调价机制测算；当前周期第 ${trend.elapsedWorkdays}/${trend.totalWorkdays} 个工作日，区间为模型误差带，预测非官方结果，最终以国家发改委公告为准。${trend.stale ? '当前为缓存降级数据。' : ''}`
}

export function projectGrade(trend: Trend, grade: FuelGrade): GradeProjection {
  const side = grade === '0' ? trend.diesel : trend.gas
  const direction = side.direction
  const directionLabel = DIRECTION_LABEL[direction]
  const official = trend.status === 'official'
  const prefix = official ? '官方' : '预计'
  const perLiter = trend.literByGrade[grade] ?? { point: 0, min: 0, max: 0 }
  const perTon = { point: side.changePerTon, min: side.perTonMin, max: side.perTonMax }
  const missingHolidayYears = trend.missingHolidayYears ?? []
  const calendarWarning =
    missingHolidayYears.length > 0
      ? `${missingHolidayYears.map((year) => `${year} 年`).join('、')}节假日未配置，工作日按周一至周五估算，置信度已下调`
      : null

  return {
    grade,
    status: trend.status,
    stale: trend.stale === true,
    direction,
    directionLabel,
    headline: `${prefix}${directionLabel}`,
    perLiter,
    perTon,
    caption:
      direction === 'flat'
        ? official
          ? '官方搁浅'
          : '搁浅'
        : `${prefix}${directionLabel} ${perLiter.point.toFixed(2)} 元/L`,
    perTonText:
      direction === 'flat'
        ? official
          ? '本次不作调整'
          : '未达 50 元/吨调整线'
        : `${official ? '官方' : '约'} ${formatInt(perTon.point)} 元/吨`,
    asOfText: official
      ? trend.asOfLabel
      : `行情截至 ${trend.asOfLabel} · 第 ${trend.elapsedWorkdays}/${trend.totalWorkdays} 个工作日`,
    info: describe(trend),
    confidence: trend.confidence,
    confidenceSummary: trend.confidenceSummary,
    confidenceFactors: trend.confidenceFactors,
    calendarWarning,
    official: trend.official,
    nextLabel: trend.nextLabel,
    nextISO: trend.nextISO,
    elapsedWorkdays: trend.elapsedWorkdays,
    totalWorkdays: trend.totalWorkdays,
  }
}

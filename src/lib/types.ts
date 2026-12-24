export type FuelGrade = '92' | '95' | '98' | '0'

export type GradeMeta = {
  id: FuelGrade
  label: string
  short: string
  hint: string
}

export const GRADES: GradeMeta[] = [
  { id: '92', label: '92# 汽油', short: '92#', hint: '主流家用车' },
  { id: '95', label: '95# 汽油', short: '95#', hint: '涡轮 / 高压缩比' },
  { id: '98', label: '98# 汽油', short: '98#', hint: '高性能车型' },
  { id: '0', label: '0# 柴油', short: '0#', hint: '柴油车' },
]

export type ProvincePrice = {
  name: string
  prices: Record<FuelGrade, number>
}

export type TrendDirection = 'up' | 'down' | 'flat'

export type GradeChange = {
  point: number
  min: number
  max: number
}

export type ConfidenceFactor = {
  key: 'progress' | 'data' | 'threshold' | 'agreement' | 'policy' | 'calendar'
  label: string
  score: number
  weight: number
  note: string
}

export type OfficialTrendMeta = {
  date: string
  url: string
  kind: 'normal' | 'controlled' | 'flat'
  mechanismGasPerTon: number
  mechanismDieselPerTon: number
  actualGasPerTon: number
  actualDieselPerTon: number
}

/** 汽油或柴油一侧的每吨测算结果（正幅度，方向由 direction 给出）。 */
export type TrendSide = {
  direction: TrendDirection
  changePerTon: number
  perTonMin: number
  perTonMax: number
}

/** 一次调价窗口的趋势快照（服务端测算与缓存的最小产物；展示口径见 trend/projection）。 */
export type Trend = {
  nextLabel: string
  nextISO: string
  gas: TrendSide
  diesel: TrendSide
  /** 各标号折合每升的正幅度（点值与误差区间）。 */
  literByGrade: Record<FuelGrade, GradeChange>
  status: 'forecast' | 'official'
  confidence: number
  confidenceFactors: ConfidenceFactor[]
  confidenceSummary: string
  /** 本轮窗口/基准日涉及但 holidays.json 未配置的年份（按周一至周五近似，会下调置信度）。 */
  missingHolidayYears?: number[]
  asOf: string
  asOfLabel: string
  elapsedWorkdays: number
  totalWorkdays: number
  official?: OfficialTrendMeta
  stale?: boolean
}

export type OilSnapshot = {
  source: 'qiyoujiage.com'
  sourceUrl: string
  fetchedAt: string
  updatedLabel: string
  trend: Trend | null
  provinces: ProvincePrice[]
  stale?: boolean
}

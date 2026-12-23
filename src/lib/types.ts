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

export const PROVINCE_NAMES = [
  '北京',
  '上海',
  '江苏',
  '天津',
  '重庆',
  '江西',
  '辽宁',
  '安徽',
  '内蒙古',
  '福建',
  '宁夏',
  '甘肃',
  '青海',
  '广东',
  '山东',
  '广西',
  '山西',
  '贵州',
  '陕西',
  '海南',
  '四川',
  '河北',
  '西藏',
  '河南',
  '新疆',
  '黑龙江',
  '吉林',
  '云南',
  '湖北',
  '浙江',
  '湖南',
] as const

export type ProvinceName = (typeof PROVINCE_NAMES)[number]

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
  key: 'progress' | 'data' | 'threshold' | 'agreement' | 'policy'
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

export type Trend = {
  nextLabel: string
  nextISO: string
  direction: TrendDirection
  directionLabel: string
  changePerTon: number
  dieselDirection: TrendDirection
  dieselDirectionLabel: string
  dieselChangePerTon: number
  literMin: number
  literMax: number
  literByGrade: Record<FuelGrade, GradeChange>
  perTonMin: number
  perTonMax: number
  dieselPerTonMin: number
  dieselPerTonMax: number
  status: 'forecast' | 'official'
  source: 'model' | 'official'
  confidence: number
  confidenceFactors: ConfidenceFactor[]
  confidenceSummary: string
  asOf: string
  asOfLabel: string
  elapsedWorkdays: number
  totalWorkdays: number
  official?: OfficialTrendMeta
  stale?: boolean
  raw: string
}

export type OilSnapshot = {
  source: 'qiyoujiage.com'
  via: '60s'
  sourceUrl: string
  fetchedAt: string
  updatedLabel: string
  trend: Trend | null
  provinces: ProvincePrice[]
  stale?: boolean
}

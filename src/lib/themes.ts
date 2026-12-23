export type ThemeId =
  | 'wasteland'
  | 'cyber'
  | 'diesel'
  | 'liquid'
  | 'lamp'
  | 'warm'
  | 'mono'

export type ThemeDefinition = {
  id: ThemeId
  name: string
  note: string
}

export const THEMES: ThemeDefinition[] = [
  { id: 'wasteland', name: '机械废土', note: '锈蚀、钢铁与荒芜废土，战损机械' },
  { id: 'cyber', name: '赛博朋克', note: '霓虹、都市与数字洪流，夜城终端' },
  { id: 'diesel', name: '柴油朋克', note: '重型机械与复古科技，黄铜齿轮' },
  { id: 'liquid', name: '液态金属', note: '银色流体与精密镜面，液态汞合金' },
  { id: 'lamp', name: '工业灯箱', note: '深墨绿与琥珀橙，工业油站灯箱' },
  { id: 'warm', name: '极简未来·黑', note: '黑白灰极简，冷峻未来终端' },
  { id: 'mono', name: '极简未来·白', note: '白灰极简，纯净未来终端' },
]

export const DEFAULT_THEME: ThemeId = 'lamp'
export const THEME_STORAGE_KEY = 'oil-theme'

export function isThemeId(value: string | null): value is ThemeId {
  return (
    value === 'wasteland' ||
    value === 'cyber' ||
    value === 'diesel' ||
    value === 'liquid' ||
    value === 'lamp' ||
    value === 'mono' ||
    value === 'warm'
  )
}

export type ThemeDefinition = {
  id: string
  name: string
  note: string
  /** 导航栏色点（CSS background 值）。 */
  dot: string
}

/** 主题目录：顺序即下拉顺序，id 兼容旧 localStorage 不再改。 */
export const THEMES = [
  {
    id: 'wasteland',
    name: '机械废土',
    note: '锈蚀、钢铁与荒芜废土，战损机械',
    dot: 'linear-gradient(135deg, #e65f52 0 50%, #2c3037 50%)',
  },
  {
    id: 'cyber',
    name: '赛博朋克',
    note: '霓虹、都市与数字洪流，夜城终端',
    dot: 'linear-gradient(135deg, #00f0ff 0 50%, #ff2bd6 50%)',
  },
  {
    id: 'diesel',
    name: '柴油朋克',
    note: '重型机械与复古科技，黄铜齿轮',
    dot: 'linear-gradient(135deg, #e0b04a 0 50%, #2a2015 50%)',
  },
  {
    id: 'liquid',
    name: '液态金属',
    note: '银色流体与精密镜面，液态汞合金',
    dot: 'conic-gradient(from 220deg, #ffffff, #8ea6ba 28%, #eef4f8 48%, #4f7394 70%, #ffffff)',
  },
  {
    id: 'lamp',
    name: '工业灯箱',
    note: '深墨绿与琥珀橙，工业油站灯箱',
    dot: 'linear-gradient(135deg, #ffb400 0 50%, #0f231c 50%)',
  },
  {
    id: 'warm',
    name: '极简未来·黑',
    note: '黑白灰极简，冷峻未来终端',
    dot: 'linear-gradient(135deg, #f5f5f5 0 50%, #171717 50%)',
  },
  {
    id: 'mono',
    name: '极简未来·白',
    note: '白灰极简，纯净未来终端',
    dot: 'linear-gradient(135deg, #ffffff 0 50%, #111111 50%)',
  },
] as const satisfies readonly ThemeDefinition[]

export type ThemeId = (typeof THEMES)[number]['id']

export const THEME_IDS: readonly ThemeId[] = THEMES.map((theme) => theme.id)
export const DEFAULT_THEME: ThemeId = 'lamp'
export const THEME_STORAGE_KEY = 'oil-theme'

export function isThemeId(value: string | null): value is ThemeId {
  return value !== null && (THEME_IDS as readonly string[]).includes(value)
}

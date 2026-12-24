/** 支持的 31 个省级地区与 qiyoujiage.com 省页路径（唯一目录）。 */
export const REGIONS = [
  { name: '北京', path: '/beijing.shtml' },
  { name: '上海', path: '/shanghai.shtml' },
  { name: '江苏', path: '/jiangsu.shtml' },
  { name: '天津', path: '/tianjin.shtml' },
  { name: '重庆', path: '/chongqing.shtml' },
  { name: '江西', path: '/jiangxi.shtml' },
  { name: '辽宁', path: '/liaoning.shtml' },
  { name: '安徽', path: '/anhui.shtml' },
  { name: '内蒙古', path: '/neimenggu.shtml' },
  { name: '福建', path: '/fujian.shtml' },
  { name: '宁夏', path: '/ningxia.shtml' },
  { name: '甘肃', path: '/gansu.shtml' },
  { name: '青海', path: '/qinghai.shtml' },
  { name: '广东', path: '/guangdong.shtml' },
  { name: '山东', path: '/shandong.shtml' },
  { name: '广西', path: '/guangxi.shtml' },
  { name: '山西', path: '/shanxi.shtml' },
  { name: '贵州', path: '/guizhou.shtml' },
  { name: '陕西', path: '/shanxi-3.shtml' },
  { name: '海南', path: '/hainan.shtml' },
  { name: '四川', path: '/sichuan.shtml' },
  { name: '河北', path: '/hebei.shtml' },
  { name: '西藏', path: '/xizang.shtml' },
  { name: '河南', path: '/henan.shtml' },
  { name: '新疆', path: '/xinjiang.shtml' },
  { name: '黑龙江', path: '/heilongjiang.shtml' },
  { name: '吉林', path: '/jilin.shtml' },
  { name: '云南', path: '/yunnan.shtml' },
  { name: '湖北', path: '/hubei.shtml' },
  { name: '浙江', path: '/zhejiang.shtml' },
  { name: '湖南', path: '/hunan.shtml' },
] as const

export type ProvinceName = (typeof REGIONS)[number]['name']

export const PROVINCE_NAMES: readonly ProvinceName[] = REGIONS.map((region) => region.name)

export function isProvinceName(value: string | null): value is ProvinceName {
  return value !== null && REGIONS.some((region) => region.name === value)
}

/**
 * 60s fuel-price 模块用到的最小 Common 适配层。
 * 上游：https://github.com/vikiboss/60s （MIT，见 src/modules/fuel-price/LICENSE-60s.txt）
 */
export class Common {
  static chromeUA =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

  static buildJson<T>(data: T, code = 200, message = '获取成功') {
    return { code, message, data }
  }

  static localeTime(ts: number | string | Date = Date.now()) {
    const date = ts instanceof Date ? ts : new Date(ts)
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).format(date)
  }
}

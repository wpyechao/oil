import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import * as cheerio from 'cheerio'

const UA = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36',
}

const holidaysUrl = new URL('../src/lib/trend/holidays.json', import.meta.url)
const { holidays, makeups } = JSON.parse(await readFile(fileURLToPath(holidaysUrl), 'utf8'))
const HOLIDAYS = new Set(holidays)
const MAKEUPS = new Set(makeups)

const THRESHOLD = 50
const TOTAL_WORKDAYS = 10
const CALIBRATION_START = '2024-03-01'

function isWorkday(date) {
  if (HOLIDAYS.has(date)) return false
  if (MAKEUPS.has(date)) return true
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  return weekday >= 1 && weekday <= 5
}

function addDays(date, days) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

function workdaysBetween(afterExclusive, toInclusive) {
  const dates = []
  for (let date = addDays(afterExclusive, 1); date <= toInclusive; date = addDays(date, 1)) {
    if (isWorkday(date)) dates.push(date)
  }
  return dates
}

function lastWorkdays(endInclusive, count) {
  const dates = []
  for (let date = endInclusive; dates.length < count; date = addDays(date, -1)) {
    if (isWorkday(date)) dates.unshift(date)
  }
  return dates
}

function nextWindowDate(afterDate) {
  let found = 0
  for (let date = addDays(afterDate, 1); ; date = addDays(date, 1)) {
    if (!isWorkday(date)) continue
    found += 1
    if (found === TOTAL_WORKDAYS) return date
  }
}

function normalizeDate(text) {
  const match = String(text).match(/(\d{4})[-年/](\d{1,2})[-月/](\d{1,2})/)
  if (!match) return null
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`
}

async function fetchJsonpArray(url) {
  const response = await fetch(url, { headers: UA })
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`)
  const text = await response.text()
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start < 0 || end < start) throw new Error(`invalid JSONP: ${url}`)
  return JSON.parse(text.slice(start, end + 1))
}

async function fetchGlobalDaily(symbol) {
  const url = `https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20_t/GlobalFuturesService.getGlobalFuturesDailyKLine?symbol=${symbol}`
  const rows = await fetchJsonpArray(url)
  return rows
    .map((row) => ({ date: row.date, close: Number(row.close) }))
    .filter((row) => Number.isFinite(row.close) && row.close > 0)
}

async function fetchScDaily() {
  const url =
    'https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20_t/InnerFuturesNewService.getDailyKLine?symbol=SC0'
  const rows = await fetchJsonpArray(url)
  return rows
    .map((row) => ({ date: row.d, close: Number(row.c) }))
    .filter((row) => Number.isFinite(row.close) && row.close > 0)
}

function priceOnOrBefore(series, date) {
  let low = 0
  let high = series.length - 1
  let answer = null
  while (low <= high) {
    const mid = (low + high) >> 1
    if (series[mid].date <= date) {
      answer = series[mid].close
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return answer
}

function averageOn(series, dates) {
  const values = dates.map((date) => priceOnOrBefore(series, date))
  if (values.some((value) => value === null)) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

const DIRECTION = {
  上调: 1,
  上涨: 1,
  提高: 1,
  下调: -1,
  下跌: -1,
  下降: -1,
  降低: -1,
}

function parseAnnouncement(text) {
  const ctrl =
    text.match(/每吨(?:分别)?应(?:分别)?(上调|上涨|提高|下调|下跌|下降|降低)(\d+)元[、和](\d+)元/) ||
    text.match(/每吨分别应(上调|上涨|提高|下调|下跌|下降|降低)(\d+)元[、和](\d+)元/)
  const after = text.match(
    /调控后实际(?:分别)?(上调|上涨|提高|下调|下跌|下降|降低)(\d+)元[、和](\d+)元/,
  )
  const normal = text.match(
    /每吨(?:分别|均)?(上调|上涨|提高|下调|下跌|下降|降低)(\d+)元(?:[、和](\d+)元)?/,
  )

  if (/不作调整/.test(text) && !ctrl && !after) {
    return { kind: 'flat', mechanismGas: 0, mechanismDiesel: 0, actualGas: 0, actualDiesel: 0 }
  }
  if (ctrl || after) {
    const mechanism = ctrl || after
    const sign = DIRECTION[mechanism[1]]
    const actualSign = after ? DIRECTION[after[1]] : sign
    return {
      kind: 'controlled',
      mechanismGas: sign * Number(mechanism[2]),
      mechanismDiesel: sign * Number(mechanism[3]),
      actualGas: actualSign * Number(after ? after[2] : mechanism[2]),
      actualDiesel: actualSign * Number(after ? after[3] : mechanism[3]),
    }
  }
  if (normal) {
    const sign = DIRECTION[normal[1]]
    const gas = sign * Number(normal[2])
    const diesel = sign * Number(normal[3] ?? normal[2])
    return { kind: 'normal', mechanismGas: gas, mechanismDiesel: diesel, actualGas: gas, actualDiesel: diesel }
  }
  return null
}

async function fetchAnnouncements() {
  const items = new Map()
  for (let page = 0; page < 60; page++) {
    const url =
      page === 0
        ? 'https://www.ndrc.gov.cn/xwdt/xwfb/'
        : `https://www.ndrc.gov.cn/xwdt/xwfb/index_${page}.html`
    let html
    try {
      const response = await fetch(url, { headers: UA })
      if (!response.ok) break
      html = await response.text()
    } catch {
      break
    }
    const $ = cheerio.load(html)
    let pageOilCount = 0
    let pageOldest = '9999-12-31'
    $('li a[href*="t20"]').each((_, anchor) => {
      const title = $(anchor).attr('title') || $(anchor).text().trim()
      const raw = $(anchor).parent().find('span').text().trim() || title
      const date = normalizeDate(raw)
      if (!date) return
      if (date < pageOldest) pageOldest = date
      if (!/成品油价格/.test(title)) return
      pageOilCount += 1
      if (!items.has(date)) {
        items.set(date, { date, title, url: new URL($(anchor).attr('href'), url).href })
      }
    })
    if (page > 0 && pageOilCount === 0 && pageOldest < '2023-12-01') break
    if (pageOldest < '2023-12-01') break
  }

  const list = [...items.values()].sort((a, b) => a.date.localeCompare(b.date))
  const parsed = []
  for (const item of list) {
    try {
      const response = await fetch(item.url, { headers: UA })
      if (!response.ok) continue
      const html = await response.text()
      const $ = cheerio.load(html)
      const text = ($('.TRS_Editor').text() || $('body').text()).replace(/\s+/g, ' ')
      const parsedItem = parseAnnouncement(text)
      if (!parsedItem) continue
      parsed.push({ ...item, ...parsedItem })
    } catch {
      // 单条公告失败不影响整体回测
    }
  }
  return parsed
}

function fitSingle(points, key, targetKey) {
  let sxy = 0
  let sxx = 0
  for (const point of points) {
    const value = point[key]
    const target = point[targetKey]
    if (!Number.isFinite(value) || !Number.isFinite(target)) continue
    sxy += value * target
    sxx += value * value
  }
  return sxx > 0 ? sxy / sxx : 0
}

function evaluate(points, predict, targetKey) {
  let absSum = 0
  let dirHit = 0
  let thresholdHit = 0
  for (const point of points) {
    const predicted = predict(point)
    const target = point[targetKey]
    absSum += Math.abs(predicted - target)
    if (Math.sign(predicted) === Math.sign(target)) dirHit += 1
    const shown = Math.abs(predicted) >= THRESHOLD ? predicted : 0
    const actual = Math.abs(target) >= THRESHOLD ? target : 0
    if (Math.sign(shown) === Math.sign(actual)) thresholdHit += 1
  }
  return {
    mae: Number((absSum / points.length).toFixed(1)),
    dir: Math.round((dirHit / points.length) * 100),
    dir50: Math.round((thresholdHit / points.length) * 100),
  }
}

async function main() {
  const [brent, wti, sc, announcements] = await Promise.all([
    fetchGlobalDaily('OIL'),
    fetchGlobalDaily('CL'),
    fetchScDaily(),
    fetchAnnouncements(),
  ])

  const points = []
  for (let index = 1; index < announcements.length; index++) {
    const current = announcements[index]
    const previous = announcements[index - 1]
    const currentDays = workdaysBetween(previous.date, current.date)
    if (currentDays.length !== TOTAL_WORKDAYS) continue
    const previousDays = lastWorkdays(previous.date, TOTAL_WORKDAYS)
    const brentCurrent = averageOn(brent, currentDays)
    const brentPrevious = averageOn(brent, previousDays)
    const wtiCurrent = averageOn(wti, currentDays)
    const wtiPrevious = averageOn(wti, previousDays)
    const scCurrent = averageOn(sc, currentDays)
    const scPrevious = averageOn(sc, previousDays)
    if ([brentCurrent, brentPrevious, wtiCurrent, wtiPrevious, scCurrent, scPrevious].some((v) => v === null)) {
      continue
    }
    points.push({
      date: current.date,
      kind: current.kind,
      gas: current.mechanismGas,
      diesel: current.mechanismDiesel,
      actualGas: current.actualGas,
      brentDelta: brentCurrent - brentPrevious,
      wtiDelta: wtiCurrent - wtiPrevious,
      scDelta: scCurrent - scPrevious,
    })
  }

  const recent = points.filter((point) => point.date >= CALIBRATION_START)
  const normal = recent.filter((point) => point.kind === 'normal')
  console.log(
    `公告 ${announcements.length} 条；有效周期 ${points.length} 个；近端样本 ${recent.length} 个（其中正常调价 ${normal.length} 个）`,
  )
  console.log(`最新公告 ${announcements.at(-1)?.date}，下一窗口 ${nextWindowDate(announcements.at(-1)?.date ?? '')}`)

  const anchors = [
    ['brentDelta', '布伦特'],
    ['wtiDelta', 'WTI'],
    ['scDelta', '上海原油 SC'],
  ]
  const fits = {}
  for (const [key, label] of anchors) {
    const gasCoef = fitSingle(normal, key, 'gas')
    const dieselCoef = fitSingle(normal, key, 'diesel')
    fits[key] = { gasCoef, dieselCoef }
    console.log(
      `${label}: 汽油 k=${gasCoef.toFixed(2)} 元/吨/美元，${JSON.stringify(evaluate(normal, (p) => p[key] * gasCoef, 'gas'))}；柴油 k=${dieselCoef.toFixed(2)}，${JSON.stringify(evaluate(normal, (p) => p[key] * dieselCoef, 'diesel'))}`,
    )
  }

  let bestWeight = null
  let bestScore = Infinity
  for (let wb = 0; wb <= 20; wb++) {
    for (let ww = 0; ww <= 20 - wb; ww++) {
      const ws = 20 - wb - ww
      const weights = { brent: wb / 20, wti: ww / 20, sc: ws / 20 }
      const predictGas = (p) =>
        weights.brent * p.brentDelta * fits.brentDelta.gasCoef +
        weights.wti * p.wtiDelta * fits.wtiDelta.gasCoef +
        weights.sc * p.scDelta * fits.scDelta.gasCoef
      const predictDiesel = (p) =>
        weights.brent * p.brentDelta * fits.brentDelta.dieselCoef +
        weights.wti * p.wtiDelta * fits.wtiDelta.dieselCoef +
        weights.sc * p.scDelta * fits.scDelta.dieselCoef
      const gasEval = evaluate(normal, predictGas, 'gas')
      const dieselEval = evaluate(normal, predictDiesel, 'diesel')
      const score = gasEval.mae + dieselEval.mae
      if (score < bestScore) {
        bestScore = score
        bestWeight = { weights, gasEval, dieselEval }
      }
    }
  }
  console.log('最佳权重搜索:', JSON.stringify(bestWeight))

  const weights = bestWeight.weights
  const predictGas = (p) =>
    weights.brent * p.brentDelta * fits.brentDelta.gasCoef +
    weights.wti * p.wtiDelta * fits.wtiDelta.gasCoef +
    weights.sc * p.scDelta * fits.scDelta.gasCoef
  console.log('全样本（含调控机制值/搁浅）评估:', JSON.stringify(evaluate(recent, predictGas, 'gas')))

  console.log('分工作日模拟（近端样本，含调控轮机制目标）:')
  for (let day = 1; day <= TOTAL_WORKDAYS; day++) {
    const error = []
    let dir50 = 0
    for (const point of recent) {
      const current = announcements.find((item) => item.date === point.date)
      if (!current) continue
      const previous = announcements[announcements.indexOf(current) - 1]
      const days = workdaysBetween(previous.date, current.date)
      if (days.length !== TOTAL_WORKDAYS) continue
      const previousDays = lastWorkdays(previous.date, TOTAL_WORKDAYS)
      const anchorKeys = [
        [brent, weights.brent, fits.brentDelta.gasCoef],
        [wti, weights.wti, fits.wtiDelta.gasCoef],
        [sc, weights.sc, fits.scDelta.gasCoef],
      ]
      let predicted = 0
      for (const [series, weight, coef] of anchorKeys) {
        const baseline = averageOn(series, previousDays)
        const currentValues = days.map((date) => priceOnOrBefore(series, date))
        const projected =
          (currentValues.slice(0, day - 1).reduce((sum, value) => sum + value, 0) +
            currentValues[day - 1] * (TOTAL_WORKDAYS - day + 1)) /
          TOTAL_WORKDAYS
        predicted += weight * coef * (projected - baseline)
      }
      const target = point.gas
      error.push(Math.abs(predicted - target))
      const shown = Math.abs(predicted) >= THRESHOLD ? predicted : 0
      const actualShown = Math.abs(target) >= THRESHOLD ? target : 0
      if (Math.sign(shown) === Math.sign(actualShown)) dir50 += 1
    }
    console.log(
      `  第 ${day}/10 个工作日: MAE ${(error.reduce((a, b) => a + b, 0) / error.length).toFixed(0)} 元/吨，方向命中 ${Math.round((dir50 / error.length) * 100)}%`,
    )
  }
}

await main()

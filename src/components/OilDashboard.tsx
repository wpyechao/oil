'use client'

import { useEffect, useState } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  Fuel,
  MapPin,
  Minus,
  RefreshCw,
} from 'lucide-react'
import { AVG_FUEL_PER_100KM, getCostImpact, rangeToKm } from '@/lib/calc'
import { formatRange } from '@/lib/format'
import { isProvinceName, PROVINCE_NAMES } from '@/lib/regions'
import { DEFAULT_THEME, THEMES, THEME_STORAGE_KEY, isThemeId, type ThemeId } from '@/lib/themes'
import { projectGrade } from '@/lib/trend/projection'
import { GRADES, type FuelGrade, type OilSnapshot } from '@/lib/types'
import { getDueTag, getWindowClock, getWindowProgress, splitRemaining } from '@/lib/window'
import ConfidenceGauge from './ConfidenceGauge'
import InfoTip from './InfoTip'
import NavSelect from './NavSelect'
import ProvinceChart from './ProvinceChart'
import WindowGauge from './WindowGauge'

const DEFAULT_PROVINCE = '浙江'
const PROVINCE_STORAGE_KEY = 'oil-province'
const GRADE_STORAGE_KEY = 'oil-grade'

type OilDashboardProps = {
  initialData: OilSnapshot | null
  initialError: string | null
}

function isOilSnapshot(value: unknown): value is OilSnapshot {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<OilSnapshot>
  return Array.isArray(candidate.provinces) && typeof candidate.updatedLabel === 'string'
}

function readErrorMessage(value: unknown): string | null {
  if (value && typeof value === 'object' && 'error' in value) {
    const message = (value as { error?: unknown }).error
    if (typeof message === 'string' && message) return message
  }
  return null
}

export default function OilDashboard({ initialData, initialError }: OilDashboardProps) {
  const [data, setData] = useState<OilSnapshot | null>(initialData)
  const [error, setError] = useState<string | null>(initialError)
  const [loading, setLoading] = useState(false)
  const [now, setNow] = useState<number | null>(null)
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME)
  const [provinceName, setProvinceName] = useState<string>(DEFAULT_PROVINCE)
  const [grade, setGrade] = useState<FuelGrade>('95')

  useEffect(() => {
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    try {
      const rootTheme = document.documentElement.dataset.theme ?? null
      if (isThemeId(rootTheme)) setTheme(rootTheme)

      const savedProvince = window.localStorage.getItem(PROVINCE_STORAGE_KEY)
      if (isProvinceName(savedProvince)) setProvinceName(savedProvince)

      const savedGrade = window.localStorage.getItem(GRADE_STORAGE_KEY)
      if (savedGrade && GRADES.some((item) => item.id === savedGrade)) {
        setGrade(savedGrade as FuelGrade)
      }
    } catch {
      // 隐私模式下 localStorage 不可用，沿用默认值
    }
  }, [])

  function chooseTheme(next: ThemeId) {
    setTheme(next)
    document.documentElement.dataset.theme = next
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // 忽略存储失败
    }
  }

  function chooseProvince(name: string) {
    setProvinceName(name)
    try {
      window.localStorage.setItem(PROVINCE_STORAGE_KEY, name)
    } catch {
      // 忽略存储失败
    }
  }

  function chooseGrade(next: FuelGrade) {
    setGrade(next)
    try {
      window.localStorage.setItem(GRADE_STORAGE_KEY, next)
    } catch {
      // 忽略存储失败
    }
  }

  async function refresh() {
    if (loading) return
    setLoading(true)
    try {
      const response = await fetch('/api/oil?refresh=1', { cache: 'no-store' })
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok || !isOilSnapshot(payload)) {
        throw new Error(readErrorMessage(payload) ?? '刷新失败，稍后再试')
      }
      setData(payload)
      setError(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '刷新失败')
    } finally {
      setLoading(false)
    }
  }

  const provinces = data?.provinces ?? []
  const province =
    provinces.find((item) => item.name === provinceName) ??
    provinces.find((item) => item.name === DEFAULT_PROVINCE) ??
    provinces[0] ??
    null
  const activeName = province?.name ?? provinceName
  const trend = data?.trend ?? null
  const gradeView = trend ? projectGrade(trend, grade) : null
  const direction = gradeView?.direction ?? 'flat'
  const clock = now === null ? null : getWindowClock(gradeView?.nextISO, now)
  const dueTag = now === null ? null : getDueTag(gradeView?.nextISO, now)
  const remaining = clock ? splitRemaining(clock.remainingMs) : null
  const passed = clock?.passed ?? false
  const gradePrice = province ? province.prices[grade] : null
  const impact = getCostImpact(gradeView, gradePrice ?? 0)
  const kmChange = rangeToKm(impact ? impact.liters200Change : { min: 0, max: 0, mid: 0 })
  const gradeMeta = GRADES.find((item) => item.id === grade) ?? GRADES[0]
  const windowProgress = getWindowProgress(gradeView)

  const chartData = provinces
    .map((item) => ({ name: item.name, price: item.prices['92'] }))
    .sort((a, b) => b.price - a.price)
  const average =
    chartData.length > 0
      ? chartData.reduce((sum, item) => sum + item.price, 0) / chartData.length
      : 0

  const clockUnits = [
    { label: '天', value: remaining?.days },
    { label: '时', value: remaining?.hours },
    { label: '分', value: remaining?.minutes },
    { label: '秒', value: remaining?.seconds },
  ]
  const clockLabel = passed
    ? '已到调价窗口'
    : remaining
      ? `距离下次调价 ${remaining.days} 天 ${remaining.hours} 时 ${remaining.minutes} 分 ${remaining.seconds} 秒`
      : '倒计时加载中'

  const trendIcon =
    direction === 'up' ? (
      <ArrowUpRight size={14} strokeWidth={2.4} aria-hidden="true" />
    ) : direction === 'down' ? (
      <ArrowDownRight size={14} strokeWidth={2.4} aria-hidden="true" />
    ) : (
      <Minus size={14} strokeWidth={2.4} aria-hidden="true" />
    )
  const trendChip = gradeView
    ? gradeView.status === 'official'
      ? '官方公布'
      : gradeView.stale
        ? '预测 · 延迟'
        : '本轮预测'
    : '暂无预测'

  const impactTone =
    impact?.direction === 'down' ? 'is-down' : impact?.direction === 'up' ? 'is-up' : 'is-flat'
  const costVerb = impact?.direction === 'down' ? '少花' : '多花'
  const literVerb = impact?.direction === 'down' ? '多加' : '少加'
  const kmVerb = impact?.direction === 'down' ? '多跑' : '少跑'

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar__inner">
          <div className="brand">
            <span className="brand__mark" aria-hidden="true">
              <Fuel size={18} strokeWidth={2.4} />
            </span>
            <span className="brand__text">
              <strong>爱老虎油</strong>
              <small>油价观测站</small>
            </span>
          </div>
          <div className="topbar__right">
            {data ? (
              <span className="topbar__stamp">
                抓取于 {data.updatedLabel}
                <InfoTip
                  align="end"
                  label="今日油价来自 qiyoujiage.com 省页解析；调价预测基于实时原油行情模型，快照缓存 30 分钟，点刷新只强刷预测。"
                />
              </span>
            ) : null}
            <NavSelect
              variant="region"
              ariaLabel="切换地区"
              value={activeName}
              options={PROVINCE_NAMES.map((name) => ({ value: name, label: name }))}
              icon={<MapPin size={13} strokeWidth={2.2} />}
              onChange={(next) => {
                if (isProvinceName(next)) chooseProvince(next)
              }}
            />
            <NavSelect
              variant="theme"
              ariaLabel="切换皮肤"
              value={theme}
              options={THEMES.map((item) => ({
                value: item.id,
                label: item.name,
                note: item.note,
                dot: item.dot,
              }))}
              onChange={(next) => {
                if (isThemeId(next)) chooseTheme(next)
              }}
            />
            <button
              type="button"
              className="refresh"
              onClick={refresh}
              disabled={loading}
              aria-label="刷新调价预测"
              title={loading ? '刷新中' : '刷新调价预测'}
            >
              <RefreshCw
                size={14}
                strokeWidth={2.2}
                className={loading ? 'is-spinning' : undefined}
                aria-hidden="true"
              />
              <span>{loading ? '抓取中' : '刷新'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="shell" id="top">
        {data ? (
          <>
            {error ? (
              <div className="banner" role="alert">
                <span>刷新失败：{error}（仍展示上次数据）</span>
                <button type="button" onClick={refresh} disabled={loading}>
                  重试
                </button>
              </div>
            ) : data.stale ? (
              <div className="banner" role="status">
                <span>源站暂时没响应，先展示 {data.updatedLabel} 的快照。</span>
                <button type="button" onClick={refresh} disabled={loading}>
                  重试
                </button>
              </div>
            ) : null}

            <section className="hero" aria-label="下次调价窗口与预测">
              <div className="hero__main">
                <p className="hero__kicker">下次调价窗口 · 北京时间</p>
                <h1 className="hero__title">
                  {gradeView ? gradeView.nextLabel : '调价窗口待公布'}
                  {dueTag ? <span className="due-tag">{dueTag}</span> : null}
                </h1>
                <p className="hero__lede">距离下次调价还有</p>
                <div className="clock" role="timer" aria-label={clockLabel}>
                  {clockUnits.map((unit) => (
                    <div className="clock__unit" key={unit.label}>
                      <span className="clock__num">
                        {unit.value === undefined ? '--' : String(unit.value).padStart(2, '0')}
                      </span>
                      <span className="clock__label">{unit.label}</span>
                    </div>
                  ))}
                </div>
                <WindowGauge progress={windowProgress} passed={passed} />
              </div>
              <aside className={`hero__trend is-${direction}`}>
                <div className="trend__top">
                  <span className={`trend__chip is-${direction}`}>
                    {trendIcon}
                    {trendChip}
                  </span>
                  <InfoTip
                    align="end"
                    label={
                      gradeView
                        ? gradeView.info
                        : '调价预测暂不可用，稍后刷新重试；最终以国家发改委公告为准。'
                    }
                  />
                </div>
                {gradeView ? (
                  <>
                    <div className="trend__headline">
                      <span className="trend__verb">{gradeView.headline}</span>
                      <span className="trend__amount">
                        <b>{formatRange(gradeView.perLiter)}</b>
                        <i>元/L</i>
                      </span>
                    </div>
                    <p className="trend__tonnage">{gradeView.perTonText}</p>
                    <p className="trend__asof">{gradeView.asOfText}</p>
                  </>
                ) : (
                  <p className="trend__empty">本轮调价预测暂时没算出来，稍后刷新试试。</p>
                )}
                <div className="confidence">
                  <ConfidenceGauge
                    value={gradeView ? gradeView.confidence : null}
                    caption={gradeView?.status === 'official' ? '官方已公布' : '估算置信度'}
                  />
                  <div className="confidence__text">
                    <h2>
                      {gradeView?.status === 'official' ? '官方结果' : '估算置信度'}
                      <InfoTip
                        align="center"
                        side="top"
                        label={
                          gradeView
                            ? gradeView.confidenceSummary
                            : '调价预测暂不可用，暂无置信度。'
                        }
                      />
                    </h2>
                    <p className={gradeView?.calendarWarning ? 'confidence__warn' : undefined}>
                      {gradeView?.status === 'official'
                        ? '以官方公告为准，不再估算'
                        : gradeView
                          ? (gradeView.calendarWarning ??
                            (gradeView.stale
                              ? '行情源降级，已下调置信度'
                              : '按工作日进度、数据质量与政策风险综合评估'))
                          : '等待预测数据'}
                    </p>
                  </div>
                </div>
              </aside>
            </section>

            <section className="panel" aria-labelledby="today-title">
              <div className="panel__head">
                <div>
                  <p className="panel__label">
                    今日油价
                    <InfoTip label="31 省最高零售价，来自 qiyoujiage.com；各标号小字为按当前模型测算、公告发布后按官方结果折算的预计涨跌。" />
                  </p>
                  <h2 className="panel__title" id="today-title">
                    {activeName} 油价
                    <span className="panel__title-sub">最高零售价 · 元/升</span>
                  </h2>
                </div>
              </div>
              <div className="grades" role="group" aria-label="油品价格，点击切换测算口径">
                {GRADES.map((item) => {
                  const price = province?.prices[item.id]
                  const active = grade === item.id
                  const itemView = trend ? projectGrade(trend, item.id) : null
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`grade${active ? ' is-active' : ''}`}
                      aria-pressed={active}
                      onClick={() => chooseGrade(item.id)}
                    >
                      <span className="grade__top">
                        <span className="grade__name">{item.label}</span>
                        <span className="grade__hint">{item.hint}</span>
                      </span>
                      <span className="grade__price">
                        <b>{price === undefined ? '—' : price.toFixed(2)}</b>
                        <i>元/L</i>
                      </span>
                      <span className="grade__foot">
                        {itemView ? (
                          <span className={`grade__forecast is-${itemView.direction}`}>
                            {itemView.caption}
                          </span>
                        ) : (
                          <span className="grade__forecast is-flat">预测暂缺</span>
                        )}
                        {active ? <span className="grade__state">按此油品测算</span> : null}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>

            <section className="panel" aria-labelledby="impact-title">
              <div className="panel__head">
                <div>
                  <p className="panel__label">
                    调价影响测算
                    <InfoTip
                      label={`按当前所选油品的最高零售价与 ${AVG_FUEL_PER_100KM.toFixed(1)} L/100km 平均油耗估算：加 50L 的花费变化、200 元能多加/少加多少油，以及这些油能多跑/少跑多少公里；涨跌口径为模型预计（官方公告后为官方结果），未计入油站优惠。`}
                    />
                  </p>
                  <h2 className="panel__title" id="impact-title">
                    加 50L / 200 元会怎样
                    <span className="panel__title-sub">
                      {activeName} · {gradeMeta.label}
                      {gradePrice !== null ? ` ${gradePrice.toFixed(2)} 元/L` : ''}
                    </span>
                  </h2>
                </div>
              </div>
              {impact ? (
                <div className="impact__grid">
                  <div className="impact__item">
                    <span className="impact__tag">加 50L</span>
                    <p className={`impact__value ${impactTone}`}>
                      {impact.direction === 'flat' ? (
                        '不涨不跌'
                      ) : (
                        <>
                          {costVerb} <b>{formatRange(impact.cost50, 2, true)}</b> 元
                        </>
                      )}
                    </p>
                  </div>
                  <div className="impact__item">
                    <span className="impact__tag">加 200 元</span>
                    <p className={`impact__value ${impactTone}`}>
                      {impact.direction === 'flat' ? (
                        '油量不变'
                      ) : (
                        <>
                          {literVerb} <b>{formatRange(impact.liters200Change, 2, true)}</b> L
                        </>
                      )}
                    </p>
                  </div>
                  <div className="impact__item">
                    <span className="impact__tag">
                      续航 · {AVG_FUEL_PER_100KM.toFixed(1)}L/100km
                    </span>
                    <p className={`impact__value ${impactTone}`}>
                      {impact.direction === 'flat' ? (
                        '续航不变'
                      ) : (
                        <>
                          {kmVerb} <b>{formatRange(kmChange, 1, true)}</b> km
                        </>
                      )}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="panel__hint">本轮调价预测还没出来，暂时没法测算。</p>
              )}
            </section>

            <section className="panel" aria-labelledby="compare-title">
              <div className="panel__head">
                <div>
                  <p className="panel__label">全国对比</p>
                  <h2 className="panel__title" id="compare-title">
                    31 省 92# 汽油价格排行
                    <span className="panel__title-sub">元/升 · 点柱条切省</span>
                  </h2>
                </div>
              </div>
              {chartData.length > 0 ? (
                <ProvinceChart
                  data={chartData}
                  current={activeName}
                  average={average}
                  onSelect={chooseProvince}
                />
              ) : (
                <p className="panel__hint">暂无各省油价数据。</p>
              )}
            </section>
          </>
        ) : (
          <section className="panel state" aria-live="polite">
            <p className="panel__label">爱老虎油</p>
            <h1>油价数据暂时没抓到</h1>
            <p>{error ?? '源站没有返回有效数据，稍后再试一次。'}</p>
            <button
              type="button"
              className="refresh refresh--primary"
              onClick={refresh}
              disabled={loading}
            >
              <RefreshCw
                size={14}
                strokeWidth={2.2}
                className={loading ? 'is-spinning' : undefined}
                aria-hidden="true"
              />
              {loading ? '抓取中…' : '重新抓取'}
            </button>
          </section>
        )}
      </main>

      <footer className="footer">
        <div className="footer__inner">
          <span>
            今日油价来自{' '}
            <a
              href={data?.sourceUrl ?? 'http://www.qiyoujiage.com/'}
              target="_blank"
              rel="noreferrer"
            >
              qiyoujiage.com
            </a>{' '}
            · 省页解析
          </span>
          <span>调价预测基于实时原油行情与 10 个工作日机制测算，最终以国家发改委公告为准</span>
        </div>
      </footer>
    </div>
  )
}

'use client'

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Fuel,
  MapPin,
  Minus,
  RefreshCw,
  X,
} from 'lucide-react'
import { AVG_FUEL_PER_100KM, getCostImpact, rangeToKm } from '@/lib/calc'
import { formatRange } from '@/lib/format'
import {
  PTR_DONE_MS,
  PTR_ERROR_MS,
  PTR_HOLD,
  PTR_RETURN_MS,
  PTR_START,
  PTR_THRESHOLD,
  getPullDistance,
} from '@/lib/pull-refresh'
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

type PtrPhase = 'idle' | 'pulling' | 'ready' | 'refreshing' | 'done' | 'error' | 'returning'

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
  const [themeSwap, setThemeSwap] = useState(0)
  const [provinceName, setProvinceName] = useState<string>(DEFAULT_PROVINCE)
  const [grade, setGrade] = useState<FuelGrade>('95')
  const [ptrPhase, setPtrPhase] = useState<PtrPhase>('idle')
  const loadingRef = useRef(false)
  const ptrPhaseRef = useRef<PtrPhase>('idle')
  const refreshRef = useRef<() => Promise<boolean>>(async () => false)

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

  useEffect(() => {
    const sync = () => {
      document.documentElement.dataset.motion =
        document.visibilityState === 'hidden' ? 'paused' : 'running'
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])

  useEffect(() => {
    if (!data) return
    if (typeof IntersectionObserver === 'undefined') return
    const targets = Array.from(document.querySelectorAll<HTMLElement>('.hero, .panel'))
    if (targets.length === 0) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          entry.target.toggleAttribute('data-offscreen', !entry.isIntersecting)
        }
      },
      { rootMargin: '80px 0px' },
    )
    targets.forEach((target) => observer.observe(target))
    return () => observer.disconnect()
  }, [data])

  useEffect(() => {
    refreshRef.current = refresh
  })

  useEffect(() => {
    const root = document.documentElement
    let touchId: number | null = null
    let startX = 0
    let startY = 0
    let tracking = false
    let active = false
    let phase: PtrPhase = 'idle'
    let timer: number | null = null
    let cancelled = false

    function setPhase(next: PtrPhase) {
      phase = next
      ptrPhaseRef.current = next
      setPtrPhase(next)
    }

    function setPull(distance: number) {
      root.style.setProperty('--ptr-pull', `${distance}px`)
    }

    function clearTimer() {
      if (timer !== null) {
        window.clearTimeout(timer)
        timer = null
      }
    }

    function atTop() {
      return (window.scrollY || document.documentElement.scrollTop || 0) <= 0
    }

    function settle() {
      clearTimer()
      setPull(0)
      setPhase('returning')
      timer = window.setTimeout(() => {
        if (cancelled) return
        setPhase('idle')
        root.style.removeProperty('--ptr-pull')
      }, PTR_RETURN_MS)
    }

    function onTouchStart(event: TouchEvent) {
      if (ptrPhaseRef.current !== 'idle' || loadingRef.current) return
      if (event.touches.length !== 1 || !atTop()) return
      const target = event.target
      if (
        target instanceof Element &&
        target.closest('.nav-menu, input, textarea, select, [role="listbox"]')
      ) {
        return
      }
      const touch = event.touches[0]
      touchId = touch.identifier
      startX = touch.clientX
      startY = touch.clientY
      tracking = true
      active = false
    }

    function onTouchMove(event: TouchEvent) {
      if (!tracking || touchId === null) return
      const touch = Array.from(event.touches).find((item) => item.identifier === touchId)
      if (!touch) return
      const dx = touch.clientX - startX
      const dy = touch.clientY - startY
      if (!active) {
        if (dy < PTR_START || dy <= Math.abs(dx)) return
        if (!atTop()) {
          tracking = false
          return
        }
        active = true
        setPhase('pulling')
      }
      if (event.cancelable) event.preventDefault()
      const distance = getPullDistance(dy)
      setPull(distance)
      const next = distance >= PTR_THRESHOLD ? 'ready' : 'pulling'
      if (next !== phase) setPhase(next)
    }

    function finishRefresh(ok: boolean) {
      if (cancelled) return
      setPhase(ok ? 'done' : 'error')
      clearTimer()
      timer = window.setTimeout(
        () => {
          if (cancelled) return
          settle()
        },
        ok ? PTR_DONE_MS : PTR_ERROR_MS,
      )
    }

    function onTouchEnd(event: TouchEvent) {
      if (!tracking || touchId === null) return
      if (Array.from(event.touches).some((item) => item.identifier === touchId)) return
      const wasActive = active
      const wasReady = phase === 'ready'
      tracking = false
      active = false
      touchId = null
      if (!wasActive) return
      if (!wasReady) {
        settle()
        return
      }
      clearTimer()
      setPull(PTR_HOLD)
      setPhase('refreshing')
      void refreshRef.current().then(finishRefresh, () => finishRefresh(false))
    }

    function onTouchCancel() {
      if (!tracking) return
      const wasActive = active
      tracking = false
      active = false
      touchId = null
      if (wasActive) settle()
    }

    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    window.addEventListener('touchcancel', onTouchCancel, { passive: true })
    return () => {
      cancelled = true
      clearTimer()
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', onTouchCancel)
      root.style.removeProperty('--ptr-pull')
    }
  }, [])

  function chooseTheme(next: ThemeId) {
    const same = next === theme
    const apply = () => {
      setTheme(next)
      document.documentElement.dataset.theme = next
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next)
      } catch {
        // 忽略存储失败
      }
    }
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!same && !reduceMotion && typeof document.startViewTransition === 'function') {
      try {
        document.startViewTransition(() => {
          flushSync(apply)
        })
        return
      } catch {
        // 视图过渡不可用时退回即时换肤 + 光刃
      }
    }
    apply()
    if (!same && !reduceMotion) setThemeSwap((count) => count + 1)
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

  async function refresh(): Promise<boolean> {
    if (loadingRef.current) return false
    loadingRef.current = true
    setLoading(true)
    try {
      const response = await fetch('/api/oil?refresh=1', { cache: 'no-store' })
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok || !isOilSnapshot(payload)) {
        throw new Error(readErrorMessage(payload) ?? '刷新失败，稍后再试')
      }
      setData(payload)
      setError(null)
      return true
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '刷新失败')
      return false
    } finally {
      loadingRef.current = false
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
      <ArrowUpRight size={14} strokeWidth={1.8} aria-hidden="true" />
    ) : direction === 'down' ? (
      <ArrowDownRight size={14} strokeWidth={1.8} aria-hidden="true" />
    ) : (
      <Minus size={14} strokeWidth={1.8} aria-hidden="true" />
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
  const ptrLabel =
    ptrPhase === 'ready'
      ? '松开刷新'
      : ptrPhase === 'refreshing'
        ? '正在刷新…'
        : ptrPhase === 'done'
          ? '已刷新'
          : ptrPhase === 'error'
            ? '刷新失败'
            : '下拉刷新'

  return (
    <div className="app" data-ptr={ptrPhase === 'idle' ? undefined : ptrPhase}>
      {themeSwap > 0 ? <div key={themeSwap} className="theme-sweep" aria-hidden="true" /> : null}
      <div
        className="ptr"
        role="status"
        aria-live="polite"
        aria-hidden={ptrPhase === 'idle' || ptrPhase === 'returning'}
      >
        <span className="ptr__pill">
          <span className="ptr__ico" aria-hidden="true">
            {ptrPhase === 'done' ? (
              <Check size={14} strokeWidth={1.8} />
            ) : ptrPhase === 'error' ? (
              <X size={14} strokeWidth={1.8} />
            ) : (
              <RefreshCw
                size={14}
                strokeWidth={1.8}
                className={ptrPhase === 'refreshing' ? 'is-spinning' : undefined}
              />
            )}
          </span>
          <span>{ptrLabel}</span>
        </span>
      </div>
      <header className="topbar">
        <div className="topbar__inner">
          <div className="brand">
            <span className="brand__mark" aria-hidden="true">
              <Fuel size={18} strokeWidth={1.8} />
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
                  label="今日油价来自 qiyoujiage.com 省页解析（31 省最高零售价，非油站实价）；调价预测基于实时原油行情模型，非官方结果；快照缓存 30 分钟，点刷新只强刷预测，最终以国家发改委公告为准。"
                />
              </span>
            ) : null}
            <NavSelect
              variant="region"
              ariaLabel="切换地区"
              value={activeName}
              options={PROVINCE_NAMES.map((name) => ({ value: name, label: name }))}
              icon={<MapPin size={14} strokeWidth={1.8} />}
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
                size={16}
                strokeWidth={1.8}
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
                </div>
                {gradeView ? (
                  <>
                    {direction === 'flat' ? (
                      <>
                        <div className="trend__headline">
                          <span className="trend__verb trend__verb--flat">
                            {gradeView.headline}
                          </span>
                        </div>
                        <p className="trend__tonnage trend__tonnage--flat">
                          {gradeView.perTonText}
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="trend__headline">
                          <span className="trend__verb">{gradeView.headline}</span>
                          <span className="trend__amount">
                            <b>{formatRange(gradeView.perLiter)}</b>
                            <i>元/L</i>
                          </span>
                        </div>
                        <p className="trend__tonnage">{gradeView.perTonText}</p>
                      </>
                    )}
                    <p className="trend__asof">{gradeView.asOfText}</p>
                  </>
                ) : (
                  <p className="trend__empty">本轮调价预测暂时没算出来，稍后刷新试试。</p>
                )}
                <div className="confidence">
                  <ConfidenceGauge
                    value={gradeView ? gradeView.confidence : null}
                    caption={gradeView?.status === 'official' ? '官方' : '估算'}
                  />
                  <div className="confidence__text">
                    <h2>
                      {gradeView?.status === 'official' ? '官方结果' : '置信度'}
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
                              : '6 因子加权 · 非官方概率'))
                          : '等待预测数据'}
                    </p>
                  </div>
                </div>
              </aside>
            </section>

            <section className="panel" aria-labelledby="today-title">
              <div className="panel__head">
                <h2 className="panel__title" id="today-title">
                  {activeName}油价
                  <span className="panel__title-sub">最高零售价 · 元/升</span>
                </h2>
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
                <h2 className="panel__title" id="impact-title">
                  加 50L / 200 元会怎样
                  <span className="panel__title-sub">
                    {activeName} · {gradeMeta.label}
                    {gradePrice !== null ? ` ${gradePrice.toFixed(2)} 元/L` : ''}
                  </span>
                </h2>
              </div>
              {impact ? (
                impact.direction === 'flat' ? (
                  <p className="impact__note">
                    <b>{gradeView?.status === 'official' ? '官方搁浅' : '预计搁浅'}</b>
                    ，加 50L 与 200 元的花费和油量都不变。
                  </p>
                ) : (
                  <div className="impact__grid">
                    <div className="impact__item">
                      <span className="impact__tag">加 50L</span>
                      <p className={`impact__value ${impactTone}`}>
                        {costVerb} <b>{formatRange(impact.cost50, 2, true)}</b> 元
                      </p>
                    </div>
                    <div className="impact__item">
                      <span className="impact__tag">加 200 元</span>
                      <p className={`impact__value ${impactTone}`}>
                        {literVerb} <b>{formatRange(impact.liters200Change, 2, true)}</b> L
                      </p>
                    </div>
                    <div className="impact__item">
                      <span className="impact__tag">
                        续航 · {AVG_FUEL_PER_100KM.toFixed(1)}L/100km
                      </span>
                      <p className={`impact__value ${impactTone}`}>
                        {kmVerb} <b>{formatRange(kmChange, 1, true)}</b> km
                      </p>
                    </div>
                  </div>
                )
              ) : (
                <p className="panel__hint">本轮调价预测还没出来，暂时没法测算。</p>
              )}
            </section>

            <section className="panel" aria-labelledby="compare-title">
              <div className="panel__head">
                <h2 className="panel__title" id="compare-title">
                  31 省 92# 汽油价格排行
                  <span className="panel__title-sub">元/升 · 较全国均价差值 · 点柱切省</span>
                </h2>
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
            <h1>油价数据暂时没抓到</h1>
            <p>{error ?? '源站没有返回有效数据，稍后再试一次。'}</p>
            <button
              type="button"
              className="refresh refresh--primary"
              onClick={refresh}
              disabled={loading}
            >
              <RefreshCw
                size={16}
                strokeWidth={1.8}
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
            · 31 省最高零售价，非油站实价
          </span>
          <span>
            调价预测基于实时原油行情与 10 个工作日机制测算，非官方结果，最终以国家发改委公告为准
          </span>
        </div>
      </footer>
    </div>
  )
}

'use client'

import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

export type ChartDatum = {
  name: string
  price: number
}

type ChartRow = ChartDatum & {
  delta: number
}

type ChartTooltipProps = {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: ChartRow }>
}

function formatDelta(value: number, digits = 2) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${Math.abs(value).toFixed(digits)}`
}

function ChartTooltip({ active, payload }: ChartTooltipProps) {
  const item = payload?.[0]?.payload
  if (!active || !item) return null
  return (
    <div className="chart-tip">
      <span>{item.name} · 92#</span>
      <strong>{item.price.toFixed(2)} 元/L</strong>
      <em>较全国均价 {formatDelta(item.delta)} 元/L</em>
    </div>
  )
}

type PriceTickProps = {
  x?: number
  y?: number
  payload?: { value?: string | number }
  prices?: Map<string, number>
  current?: string
}

function PriceTick({ x = 0, y = 0, payload, prices, current }: PriceTickProps) {
  const name = String(payload?.value ?? '')
  const price = prices?.get(name)
  if (price === undefined) return null
  const active = name === current
  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={-104}
        y={0}
        textAnchor="start"
        dominantBaseline="central"
        fill={active ? 'var(--accent)' : 'var(--ink-soft)'}
        fontSize={12}
        fontWeight={active ? 700 : 500}
      >
        {name}
      </text>
      <text
        x={-12}
        y={0}
        textAnchor="end"
        dominantBaseline="central"
        fill={active ? 'var(--accent)' : 'var(--muted)'}
        fontSize={12}
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {price.toFixed(2)}
      </text>
    </g>
  )
}

type ProvinceChartProps = {
  data: ChartDatum[]
  current: string
  average: number
  onSelect: (name: string) => void
}

export default function ProvinceChart({ data, current, average, onSelect }: ProvinceChartProps) {
  const [compact, setCompact] = useState(false)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(max-width: 720px)')
    const apply = () => setCompact(media.matches)
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [])

  if (data.length === 0) return null

  const rows: ChartRow[] = data.map((item) => ({ ...item, delta: item.price - average }))
  const collapsible = compact && rows.length > 11
  const keepNames = new Set([
    ...rows.slice(0, 5).map((item) => item.name),
    ...rows.slice(-5).map((item) => item.name),
  ])
  if (!keepNames.has(current)) keepNames.add(current)
  const visible = collapsible && !expanded ? rows.filter((item) => keepNames.has(item.name)) : rows
  const priceByName = new Map(rows.map((item) => [item.name, item.price]))

  const maxAbs = Math.max(...rows.map((item) => Math.abs(item.delta)), 0.02)
  const bound = Math.ceil((maxAbs + 0.02) * 10) / 10
  const ticks = [-bound, -bound / 2, 0, bound / 2, bound]
  const height = collapsible && !expanded ? 304 : 560

  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          data={visible}
          layout="vertical"
          margin={{ top: 6, right: 30, bottom: 2, left: 0 }}
          barCategoryGap="22%"
        >
          <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
          <XAxis
            type="number"
            domain={[-bound, bound]}
            ticks={ticks}
            tickFormatter={(value: number) => formatDelta(value)}
            tick={{ fill: 'var(--muted)', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={112}
            interval={0}
            axisLine={false}
            tickLine={false}
            tick={<PriceTick prices={priceByName} current={current} />}
          />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--chart-cursor)' }} />
          <ReferenceLine x={0} stroke="var(--accent-2)" strokeDasharray="3 4" />
          <Bar
            dataKey="delta"
            radius={2}
            isAnimationActive={false}
            onClick={(entry: unknown) => {
              const candidate = entry as { name?: string; payload?: { name?: string } } | null
              const name = candidate?.payload?.name ?? candidate?.name
              if (name) onSelect(name)
            }}
          >
            {visible.map((item) => (
              <Cell
                key={item.name}
                fill={item.name === current ? 'var(--accent)' : 'var(--chart-bar)'}
                className="chart__cell"
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <p className="chart__note">
        <span className="chart__avg-line" aria-hidden="true" />
        0 线 = 31 省 92# 均价 {average.toFixed(2)} 元/L；右偏高于均价，左偏低于均价
      </p>
      {collapsible ? (
        <button
          type="button"
          className="chart__toggle"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
        >
          {expanded ? '收起，只看最高/最低 5 省与当前省' : `展开全部 ${rows.length} 省`}
          <ChevronDown
            size={14}
            strokeWidth={1.8}
            className={expanded ? 'is-flipped' : undefined}
            aria-hidden="true"
          />
        </button>
      ) : null}
    </div>
  )
}

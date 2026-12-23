'use client'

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

type ChartTooltipProps = {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: ChartDatum }>
}

function ChartTooltip({ active, payload }: ChartTooltipProps) {
  const item = payload?.[0]?.payload
  if (!active || !item) return null
  return (
    <div className="chart-tip">
      <span>{item.name} · 92#</span>
      <strong>{item.price.toFixed(2)} 元/L</strong>
    </div>
  )
}

type ProvinceChartProps = {
  data: ChartDatum[]
  current: string
  average: number
  onSelect: (name: string) => void
}

export default function ProvinceChart({ data, current, average, onSelect }: ProvinceChartProps) {
  if (data.length === 0) return null

  const values = data.map((item) => item.price)
  const domainMin = Math.floor((Math.min(...values) - 0.12) * 20) / 20
  const domainMax = Math.ceil((Math.max(...values) + 0.16) * 20) / 20

  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height={720}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 6, right: 46, bottom: 2, left: 0 }}
          barCategoryGap="24%"
        >
          <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
          <XAxis
            type="number"
            domain={[domainMin, domainMax]}
            tickCount={5}
            tickFormatter={(value: number) => value.toFixed(2)}
            tick={{ fill: 'var(--muted)', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={56}
            interval={0}
            tick={{ fill: 'var(--ink-soft)', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--chart-cursor)' }} />
          <ReferenceLine
            x={average}
            stroke="var(--accent-2)"
            strokeDasharray="3 4"
            ifOverflow="extendDomain"
          />
          <Bar
            dataKey="price"
            radius={[0, 3, 3, 0]}
            isAnimationActive={false}
            onClick={(entry: unknown) => {
              const candidate = entry as { name?: string; payload?: { name?: string } } | null
              const name = candidate?.payload?.name ?? candidate?.name
              if (name) onSelect(name)
            }}
            label={{
              position: 'right',
              fill: 'var(--ink-soft)',
              fontSize: 11,
              formatter: (value) => Number(value ?? 0).toFixed(2),
            }}
          >
            {data.map((item) => (
              <Cell
                key={item.name}
                fill={item.name === current ? 'var(--accent)' : 'var(--chart-bar)'}
                className="chart__cell"
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <p className="chart__legend">
        <span className="chart__key chart__key--current" aria-hidden="true" />
        当前
        <span className="chart__key chart__key--avg" aria-hidden="true" />
        均价 {average.toFixed(2)} 元/L
      </p>
    </div>
  )
}

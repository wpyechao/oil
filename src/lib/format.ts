export function formatRange(
  range: { min: number; max: number },
  digits = 2,
  absolute = false,
): string {
  const a = absolute ? Math.abs(range.min) : range.min
  const b = absolute ? Math.abs(range.max) : range.max
  const low = Math.min(a, b).toFixed(digits)
  const high = Math.max(a, b).toFixed(digits)
  return low === high ? low : `${low}–${high}`
}

export function formatSigned(value: number, digits = 2): string {
  const rounded = Number(value.toFixed(digits))
  if (rounded === 0) return (0).toFixed(digits)
  const sign = rounded > 0 ? '+' : '−'
  return `${sign}${Math.abs(rounded).toFixed(digits)}`
}

export function formatInt(value: number): string {
  return new Intl.NumberFormat('zh-CN').format(value)
}

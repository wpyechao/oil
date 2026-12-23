type ConfidenceGaugeProps = {
  value: number | null
}

const RADIUS = 66
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

export default function ConfidenceGauge({ value }: ConfidenceGaugeProps) {
  const safe = value === null ? null : Math.max(0, Math.min(100, value))
  const dash = safe === null ? 0 : (safe / 100) * CIRCUMFERENCE

  return (
    <div
      className="gauge"
      role="img"
      aria-label={safe === null ? '估算置信度加载中' : `估算置信度 ${safe}%`}
    >
      <svg viewBox="0 0 168 168" aria-hidden="true">
        <circle className="gauge__ticks" cx="84" cy="84" r="77" />
        <circle className="gauge__track" cx="84" cy="84" r={RADIUS} />
        <circle
          className="gauge__value"
          cx="84"
          cy="84"
          r={RADIUS}
          strokeDasharray={`${dash} ${CIRCUMFERENCE}`}
        />
      </svg>
      <div className="gauge__center">
        <span className="gauge__num">
          {safe === null ? '—' : safe}
          <small>%</small>
        </span>
        <span className="gauge__cap">估算置信度</span>
      </div>
    </div>
  )
}

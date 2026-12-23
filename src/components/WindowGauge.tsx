import InfoTip from './InfoTip'

type WindowGaugeProps = {
  progress: number | null
  passed: boolean
}

export default function WindowGauge({ progress, passed }: WindowGaugeProps) {
  const safe = progress === null ? null : Math.min(1, Math.max(0, progress))
  const percent = safe === null ? 0 : Math.round(safe * 100)

  return (
    <div className="window-gauge">
      <div className="window-gauge__meta">
        <span>
          {passed ? '已到调价窗口' : '本轮窗口进度'}
          <InfoTip
            side="top"
            label="按 10 个工作日调价周期计算已走进度（已计入法定节假日与调休工作日）；成品油调价窗口约每 10 个工作日开启一次。"
          />
        </span>
        <strong>{safe === null ? '—' : `${percent}%`}</strong>
      </div>
      <div
        className="window-gauge__track"
        role="progressbar"
        aria-label="本轮调价周期进度"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span className="window-gauge__fill" style={{ transform: `scaleX(${safe ?? 0})` }} />
        <span className="window-gauge__segments" aria-hidden="true" />
      </div>
    </div>
  )
}

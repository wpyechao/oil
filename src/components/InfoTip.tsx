import { Info } from 'lucide-react'

type InfoTipProps = {
  label: string
  align?: 'start' | 'end' | 'center'
  side?: 'top' | 'bottom'
}

export default function InfoTip({ label, align = 'start', side = 'bottom' }: InfoTipProps) {
  return (
    <span
      className={`info${align === 'end' ? ' info--end' : ''}${align === 'center' ? ' info--center' : ''}${side === 'top' ? ' info--top' : ''}`}
      tabIndex={0}
      role="note"
      aria-label={label}
      data-tip={label}
    >
      <Info size={14} strokeWidth={1.8} aria-hidden="true" />
    </span>
  )
}

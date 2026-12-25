'use client'

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import { Check, ChevronDown } from 'lucide-react'

export type NavSelectOption = {
  value: string
  label: string
  note?: string
  dot?: string
}

type NavSelectProps = {
  variant: 'region' | 'theme'
  ariaLabel: string
  value: string
  options: readonly NavSelectOption[]
  icon?: ReactNode
  onChange: (value: string) => void
}

function dotStyle(dot: string | undefined): CSSProperties | undefined {
  return dot ? ({ '--skin-dot': dot } as CSSProperties) : undefined
}

export default function NavSelect({
  variant,
  ariaLabel,
  value,
  options,
  icon,
  onChange,
}: NavSelectProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

  const optionCount = options.length
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )
  const selected = options[selectedIndex] ?? options[0]

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  useEffect(() => {
    if (!open || activeIndex < 0) return
    const list = listRef.current
    const option = list?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
    if (!list || !option) return
    const top = option.offsetTop
    const bottom = top + option.offsetHeight
    if (top < list.scrollTop) list.scrollTop = top
    else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight
    }
  }, [open, activeIndex])

  function openAt(index: number) {
    if (optionCount === 0) return
    setActiveIndex(Math.min(Math.max(index, 0), optionCount - 1))
    setOpen(true)
  }

  function commit(next: string) {
    setOpen(false)
    onChange(next)
    triggerRef.current?.focus()
  }

  function handleTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (optionCount === 0) return
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        openAt(selectedIndex)
      }
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((activeIndex + 1) % optionCount)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((activeIndex - 1 + optionCount) % optionCount)
    } else if (event.key === 'Home') {
      event.preventDefault()
      setActiveIndex(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setActiveIndex(optionCount - 1)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      const target = options[activeIndex]
      if (target) commit(target.value)
    } else if (event.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div
      ref={rootRef}
      className={`nav-field nav-field--${variant}${open ? ' is-open' : ''}`}
      data-value={value}
    >
      <button
        ref={triggerRef}
        type="button"
        className="nav-field__trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? setOpen(false) : openAt(selectedIndex))}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="nav-field__ico" aria-hidden="true">
          {variant === 'theme' ? (
            <span className="nav-field__dot" data-skin={value} style={dotStyle(selected?.dot)} />
          ) : (
            icon
          )}
        </span>
        <span className="nav-field__value">{selected?.label ?? value}</span>
        <ChevronDown className="nav-field__chev" size={14} strokeWidth={1.8} aria-hidden="true" />
      </button>

      {open ? (
        <div
          ref={listRef}
          id={menuId}
          className={`nav-menu nav-menu--${variant === 'region' ? 'regions' : 'themes'}`}
          role="listbox"
          aria-label={ariaLabel}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value
            const isActive = index === activeIndex
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                tabIndex={-1}
                data-index={index}
                data-value={option.value}
                className={`nav-menu__option${isSelected ? ' is-selected' : ''}${isActive ? ' is-active' : ''}`}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => commit(option.value)}
              >
                {variant === 'theme' ? (
                  <span
                    className="nav-field__dot nav-menu__swatch"
                    data-skin={option.value}
                    style={dotStyle(option.dot)}
                    aria-hidden="true"
                  />
                ) : null}
                <span className="nav-menu__copy">
                  <span className="nav-menu__label">{option.label}</span>
                  {option.note ? <span className="nav-menu__note">{option.note}</span> : null}
                </span>
                {isSelected ? (
                  <Check className="nav-menu__check" size={14} strokeWidth={1.8} aria-hidden="true" />
                ) : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

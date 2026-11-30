import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Icon } from './Icon'
import { Check, ChevronDown, Search } from './icon-set'

export interface SelectOption<T extends string = string> {
  value: T
  label: string
  /** small muted text right of the label (e.g. a path or a version note) */
  hint?: string
}

interface Props<T extends string> {
  value: T
  options: ReadonlyArray<SelectOption<T>>
  onChange: (value: T) => void
  placeholder?: string
  disabled?: boolean
  ariaLabel?: string
  class?: string
  /** show a filter field at the top; defaults to on for lists longer than 8 */
  search?: boolean
  /** menu alignment against the trigger */
  align?: 'left' | 'right'
  /** menu width in px (defaults to the trigger width, at least 200) */
  menuWidth?: number
}

/**
 * Themed replacement for the native <select>: glass menu, check on the selected row, filter field on long lists,
 * keyboard navigation (↑ ↓ Enter Esc, type to filter), and it flips upward when there is no room below.
 */
export function Select<T extends string>({ value, options, onChange, placeholder = 'Select…', disabled, ariaLabel, class: cls = '', search, align = 'left', menuWidth }: Props<T>) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const [up, setUp] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const withSearch = search ?? options.length > 8
  const current = options.find((o) => o.value === value)

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return words.length ? options.filter((o) => words.every((w) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(w))) : options
  }, [options, q])

  const openMenu = () => {
    if (disabled) return
    const r = trigger.current?.getBoundingClientRect()
    const z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1
    if (r) setUp(window.innerHeight - r.bottom < 330 * z && r.top > window.innerHeight - r.bottom)
    setQ('')
    setHi(Math.max(0, options.findIndex((o) => o.value === value)))
    setOpen(true)
  }
  const close = (refocus = true) => { setOpen(false); if (refocus) trigger.current?.focus() }
  const pick = (o: SelectOption<T>) => { onChange(o.value); close() }

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', onDown)
    if (withSearch) field.current?.focus()
    return () => window.removeEventListener('mousedown', onDown)
  }, [open])
  useEffect(() => setHi(0), [q])
  useEffect(() => { list.current?.querySelector<HTMLElement>('[data-hi="true"]')?.scrollIntoView({ block: 'nearest' }) }, [hi, open])

  const onKey = (e: KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openMenu() }
      return
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => (h + 1) % Math.max(1, shown.length)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => (h - 1 + shown.length) % Math.max(1, shown.length)) }
    else if (e.key === 'Enter') { e.preventDefault(); const o = shown[hi]; if (o) pick(o) }
    else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <div ref={root} class={`dd ${cls}`} onKeyDown={onKey}>
      <button ref={trigger} type="button" class={`select dd__btn${open ? ' is-open' : ''}`} disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel} onClick={() => (open ? close(false) : openMenu())}>
        <span class={`dd__val${current ? '' : ' dd__val--ph'}`}>{current?.label ?? placeholder}</span>
        <Icon icon={ChevronDown} size={16} stroke={2.25} class="dd__chev" />
      </button>
      {open && (
        <div class={`dd__menu${up ? ' dd__menu--up' : ''}${align === 'right' ? ' dd__menu--right' : ''}`} style={menuWidth ? { width: `${menuWidth}px` } : undefined}>
          {withSearch && (
            <label class="dd__search"><Icon icon={Search} size={15} /><input ref={field} placeholder="Search…" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
          )}
          <div ref={list} class="dd__list" role="listbox" aria-label={ariaLabel}>
            {shown.length === 0 && <div class="dd__none">No results</div>}
            {shown.map((o, i) => (
              <button key={o.value} type="button" role="option" class="dd__item" data-hi={i === hi} aria-selected={o.value === value} onMouseMove={() => setHi(i)} onClick={() => pick(o)}>
                <span class="dd__label">{o.label}</span>
                {o.hint && <small>{o.hint}</small>}
                {o.value === value && <Icon icon={Check} size={15} stroke={2.5} class="dd__check" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

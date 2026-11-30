import type { ComponentChildren, JSX } from 'preact'
import { Loader, type IconFunction } from './icon-set'
import { Icon } from './Icon'

type BtnProps = Omit<JSX.IntrinsicElements['button'], 'size' | 'icon'> & {
  variant?: 'default' | 'primary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  icon?: IconFunction
  loading?: boolean
  iconOnly?: boolean
  label?: string
}

export function Button({ variant = 'default', size = 'md', icon, loading, iconOnly, label, children, class: cls = '', disabled, ...rest }: BtnProps) {
  const classes = ['btn', variant !== 'default' && `btn--${variant}`, size !== 'md' && `btn--${size}`, iconOnly && 'btn--icon', cls].filter(Boolean).join(' ')
  return (
    <button {...rest} class={classes} disabled={disabled || loading} aria-label={label ?? (iconOnly ? String(rest.title ?? '') : undefined)} type="button">
      {loading ? <Icon icon={Loader} size={16} class="spin" /> : icon ? <Icon icon={icon} size={size === 'lg' ? 20 : 16} /> : null}
      {children}
    </button>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ComponentChildren; tone?: 'neutral' | 'accent' | 'success' | 'danger' | 'warn' }) {
  return <span class={`badge${tone !== 'neutral' ? ` badge--${tone}` : ''}`}>{children}</span>
}

export function Field({ label, hint, children }: { label: string; hint?: ComponentChildren; children: ComponentChildren }) {
  return (
    <label class="field">
      <span class="field__label">{label}</span>
      {children}
      {hint && <span class="field__hint">{hint}</span>}
    </label>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" class="toggle" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} />
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: readonly T[]; onChange: (v: T) => void }) {
  return (
    <div class="segmented" role="group">
      {options.map((o) => (
        <button type="button" key={o} aria-pressed={o === value} onClick={() => onChange(o)}>
          {o}
        </button>
      ))}
    </div>
  )
}

export function Slider({ value, min, max, step = 1, onChange, onCommit }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; onCommit?: (v: number) => void }) {
  const fill = ((value - min) / (max - min)) * 100
  return (
    <input
      class="slider"
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      style={{ '--fill': `${fill}%` }}
      onInput={(e) => onChange(Number((e.currentTarget as HTMLInputElement).value))}
      onChange={(e) => onCommit?.(Number((e.currentTarget as HTMLInputElement).value))}
    />
  )
}

export function Progress({ value }: { value: number | null }) {
  return (
    <div class={`progress${value === null ? ' progress--indeterminate' : ''}`} role="progressbar" aria-valuenow={value === null ? undefined : Math.round(value * 100)}>
      <span style={{ width: value === null ? undefined : `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }} />
    </div>
  )
}

const dim = (v: string | number) => (typeof v === 'number' ? `${v}px` : v)

export function Skeleton({ w = '100%', h = 16, r }: { w?: string | number; h?: string | number; r?: number }) {
  return <div class="skeleton" style={{ width: dim(w), height: dim(h), borderRadius: r === undefined ? undefined : dim(r) }} />
}

export function EmptyState({ icon, title, children, action }: { icon: IconFunction; title: string; children?: ComponentChildren; action?: ComponentChildren }) {
  return (
    <div class="empty">
      <div class="empty__icon">
        <Icon icon={icon} size={26} />
      </div>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

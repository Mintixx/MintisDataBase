import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { toasts } from '../../lib/store'
import { CircleCheck, CircleX, Info, X } from './icon-set'
import { Icon } from './Icon'
import { Button } from './controls'

export function Modal({ title, onClose, children, footer, wide, className }: { title: string; onClose: () => void; children: ComponentChildren; footer?: ComponentChildren; wide?: boolean; className?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div class="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div class={`modal${wide ? ' modal--wide' : ''}${className ? ` ${className}` : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div class="modal__head">
          <h2>{title}</h2>
          <Button variant="ghost" size="sm" iconOnly icon={X} title="Close" onClick={onClose} />
        </div>
        <div class="modal__body">{children}</div>
        {footer && <div class="modal__foot">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmModal({ title, body, confirmLabel, danger, onConfirm, onClose }: { title: string; body: ComponentChildren; confirmLabel: string; danger?: boolean; onConfirm: () => void | Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            loading={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onConfirm()
              } finally {
                setBusy(false)
              }
              onClose()
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p style={{ color: 'var(--text-dim)' }}>{body}</p>
    </Modal>
  )
}

export function Toasts() {
  return (
    <div class="toasts" role="status" aria-live="polite">
      {toasts.value.map((t) => (
        <div key={t.id} class={`toast toast--${t.kind}`}>
          <Icon icon={t.kind === 'error' ? CircleX : t.kind === 'success' ? CircleCheck : Info} />
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  )
}

/** Small popover menu that closes on outside click / Escape. */
export function Dropdown({ trigger, children, align = 'right', up }: { trigger: (toggle: () => void, open: boolean) => ComponentChildren; children: (close: () => void) => ComponentChildren; align?: 'left' | 'right'; up?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      {trigger(() => setOpen((o) => !o), open)}
      {open && (
        <div class="menu" style={{ [align]: 0, ...(up ? { bottom: 'calc(100% + 6px)' } : { top: 'calc(100% + 6px)' }) }}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

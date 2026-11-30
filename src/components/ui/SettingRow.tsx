import type { ComponentChildren } from 'preact'

export function SettingRow({ title, desc, children, stack }: { title: string; desc?: ComponentChildren; children?: ComponentChildren; stack?: boolean }) {
  return (
    <div class={`setting-row${stack ? ' setting-row--stack' : ''}`}>
      <div class="setting-row__text">
        <div class="setting-row__title">{title}</div>
        {desc && <div class="setting-row__desc">{desc}</div>}
      </div>
      {children && <div class="setting-row__control">{children}</div>}
    </div>
  )
}

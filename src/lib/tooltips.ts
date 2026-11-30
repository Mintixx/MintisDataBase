/**
 * Mintis never shows the OS tooltip. Any element that still carries a native title="…" is converted on first hover into
 * a data-tip (rendered as a glass tooltip by shell.css). The aria-label / visible text stay the accessible name.
 */
export function installTooltips(): void {
  document.addEventListener('mouseover', (e) => {
    const el = (e.target as Element | null)?.closest?.('[title]')
    const t = el?.getAttribute('title')
    if (el && t) {
      el.setAttribute('data-tip', t)
      if (!el.hasAttribute('aria-label') && !el.textContent?.trim()) el.setAttribute('aria-label', t)
      el.removeAttribute('title')
    }
  }, true)
}

import logoUrl from '../../static/brand/logo.png'

/** The Mintis mark. Sized by height – the width follows the file's own proportions, so it is never stretched. */
export function Logo({ size = 30, class: cls }: { size?: number; class?: string }) {
  return <img class={cls} src={logoUrl} height={size} style={{ height: `${size}px`, width: 'auto' }} alt="Mintis" draggable={false} />
}

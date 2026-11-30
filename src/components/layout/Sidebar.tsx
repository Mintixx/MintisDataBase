import type { AppPage } from '../../../shared/types'
import { activeAccount, navigate, openWardrobe, route, settingsOpen, system } from '../../lib/store'
import { Icon } from '../ui/Icon'
import { Box, Gamepad2, LayoutGrid, Newspaper, Settings, Shirt, type IconFunction } from '../ui/icon-set'

/** Pages that live "inside" a sidebar entry keep that entry highlighted. */
const OWNER: Record<AppPage, AppPage> = { home: 'home', library: 'library', discover: 'discover', news: 'news', downloads: 'library', partners: 'partners', settings: 'settings', wardrobe: 'wardrobe' }

/** Left rail, one piece with the header: icon above a small uppercase label, version pinned to the bottom. */
export function Sidebar() {
  const current = OWNER[route.value.page]
  const locked = !activeAccount()
  const item = (key: string, label: string, icon: IconFunction, active: boolean, onClick: () => void, disabled = false) => (
    <button key={key} type="button" class="side__item" aria-current={active ? 'page' : undefined} disabled={disabled} onClick={onClick}>
      <Icon icon={icon} size={22} stroke={1.5} />
      <span>{label}</span>
    </button>
  )
  return (
    <nav class="side" aria-label="Primary">
      {item('home', 'PLAY', Gamepad2, !settingsOpen.value && current === 'home', () => navigate('home'), locked)}
      {item('library', 'PROFILES', LayoutGrid, !settingsOpen.value && current === 'library', () => navigate('library'), locked)}
      {item('discover', 'BROWSE', Box, !settingsOpen.value && current === 'discover', () => navigate('discover'), locked)}
      {item('news', 'NEWS', Newspaper, !settingsOpen.value && current === 'news', () => navigate('news'), locked)}
      {item('wardrobe', 'WARDROBE', Shirt, !settingsOpen.value && current === 'wardrobe', openWardrobe, locked)}
      <div class="side__spacer" />
      {item('settings', 'SETTINGS', Settings, settingsOpen.value, () => navigate('settings'))}
      <div class="side__ver">v{system.value?.appVersion ?? ''}</div>
    </nav>
  )
}

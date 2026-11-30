import { useEffect } from 'preact/hooks'
import { Logo } from './components/ui/Logo'
import { backgroundUrl } from './lib/backgrounds'
import { activeAccount, createInstanceOpen, navigate, paletteOpen, projectModal, ready, route, settings, settingsOpen, system } from './lib/store'
import { Sidebar } from './components/layout/Sidebar'
import { signIn, TitleBar, WindowControls } from './components/layout/TitleBar'
import { Wizard } from './components/layout/Wizard'
import { CreateInstanceForm } from './components/instances/CreateInstance'
import { Modal, Toasts } from './components/ui/overlays'
import { Wardrobe } from './components/wardrobe/Wardrobe'
import { Home } from './views/Home'
import { Library } from './views/Library'
import { Partners } from './views/Partners'
import { Downloads } from './views/Downloads'
import { Discover } from './views/Discover'
import { News } from './views/News'
import { ProjectPage } from './components/ProjectPage'
import { CommandPalette } from './components/CommandPalette'
import { startFriends } from './lib/friends'
import { SettingsPage } from './views/Settings'
import { Button } from './components/ui/controls'
import { Settings as SettingsIcon } from './components/ui/icon-set'
import signedOutBackground from './static/art/default.jpg?url'

const PAGES = { home: Home, library: Library, partners: Partners, discover: Discover, news: News, downloads: Downloads, wardrobe: Wardrobe } as const

/** The UI is designed on a 1280 × 800 canvas; the whole shell scales proportionally (CSS zoom) to the window. */
const BASE_W = 1280
const BASE_H = 800
function useScale(): void {
  useEffect(() => {
    const fit = () => document.documentElement.style.setProperty('--z', String(Math.min(2.4, Math.max(0.6, Math.min(window.innerWidth / BASE_W, window.innerHeight / BASE_H)))))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
}

function useFriends(): void {
  useEffect(() => startFriends(), [])
}

function useHotkeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (activeAccount()) paletteOpen.value = !paletteOpen.value
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

function SignedOutScreen({ mac }: { mac: boolean }) {
  return (
    <main class="login-screen">
      <section class="login-screen__art" style={{ backgroundImage: `url("${signedOutBackground}")` }}>
        <div class="login-screen__art-brand"><Logo size={42} /><span>MINTIS</span></div>
        <div class="login-screen__art-copy">
          <span>YOUR NEXT WORLD STARTS HERE</span>
          <h1>Make every<br />world yours.</h1>
          <p>One place to launch, customize, and explore Minecraft.</p>
        </div>
        <span class="login-screen__art-tag">MINECRAFT · JAVA EDITION</span>
      </section>
      <section class="login-screen__panel">
        <div class="login-screen__top">
          <Button variant="ghost" size="sm" icon={SettingsIcon} onClick={() => navigate('settings')}>Settings</Button>
          {!mac && <WindowControls />}
        </div>
        <div class="login-screen__content">
          <Logo size={46} class="login-screen__logo" />
          <span class="login-screen__eyebrow">WELCOME TO MINTIS</span>
          <h2>Your Minecraft,<br />all in one place.</h2>
          <p class="login-screen__intro">Sign in with Microsoft to unlock the launcher and get started.</p>
          <div class="login-screen__features">
            <div><b>Profiles & versions</b><span>Keep your Minecraft setups organized.</span></div>
            <div><b>Skins & capes</b><span>Make your character yours.</span></div>
            <div><b>Friends</b><span>Log in to access friends and join their games.</span></div>
          </div>
          <Button variant="primary" size="lg" class="login-screen__microsoft" onClick={() => void signIn()}>
            <span class="login-screen__ms-icon" aria-hidden="true"><i /><i /><i /><i /></span>
            Sign in with Microsoft
          </Button>
          <p class="login-screen__note">Your Microsoft password is entered only in Microsoft’s official sign-in window.</p>
        </div>
      </section>
    </main>
  )
}

export function App() {
  useScale()
  useHotkeys()
  useFriends()
  const signedIn = !!activeAccount()
  const bg = backgroundUrl(settings.value?.appearance.background ?? 'rotate')
  useEffect(() => {
    if (signedIn) return
    createInstanceOpen.value = false
    paletteOpen.value = false
    projectModal.value = null
  }, [signedIn])
  useEffect(() => { if (bg) document.documentElement.style.setProperty('--wall', `url("${bg}")`) }, [bg])
  if (!ready.value || !settings.value) return <div class="splash"><Logo size={64} /></div>
  const mac = system.value?.platform === 'darwin'
  if (!signedIn) {
    return (
      <div class={`shell platform-${system.value?.platform ?? 'win32'}`} data-page="login">
        <SignedOutScreen mac={mac} />
        {settingsOpen.value && <Modal title="Settings" className="modal--settings" onClose={() => (settingsOpen.value = false)}><SettingsPage /></Modal>}
        <Toasts />
      </div>
    )
  }
  const Page = PAGES[route.value.page as keyof typeof PAGES] ?? Home
  // Re-keying on page + instance replays the page entrance transition on every navigation.
  const pageKey = `${route.value.page}:${route.value.instanceId ?? ''}`
  return (
    <div class={`shell platform-${system.value?.platform ?? 'win32'}`} data-page={route.value.page}>
      <TitleBar mac={mac} />
      <div class="body">
        <Sidebar />
        <div class="view">
          <i class="view__bg" />
          <main class="main" id="main">
            <Page key={pageKey} />
          </main>
          {signedIn && projectModal.value && <ProjectPage id={projectModal.value} key={projectModal.value} />}
        </div>
      </div>
      {signedIn && createInstanceOpen.value && (
        <Modal title="New profile" onClose={() => (createInstanceOpen.value = false)}>
          <CreateInstanceForm onCreated={(i) => { createInstanceOpen.value = false; navigate('library', i.id) }} />
        </Modal>
      )}
      {settingsOpen.value && <Modal title="Settings" className="modal--settings" onClose={() => (settingsOpen.value = false)}><SettingsPage /></Modal>}
      {signedIn && paletteOpen.value && <CommandPalette />}
      {signedIn && !settings.value.setupComplete && <Wizard />}
      <Toasts />
    </div>
  )
}

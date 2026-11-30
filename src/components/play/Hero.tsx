import { useEffect, useRef, useState } from 'preact/hooks'
import { backgroundUrl } from '../../lib/backgrounds'
import { drawMcText } from '../../lib/mcfont'
import { activeAccount, settings } from '../../lib/store'
import { signIn } from '../layout/TitleBar'
import { LaunchButton } from './LaunchButton'
import { EMOTES, PlayerModel, VIEW } from './PlayerModel'

/** The in-game name tag: white Minecraft-style bitmap text with the dark drop shadow, on a dark plate. */
function NameTag({ name, onClick }: { name: string; onClick?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => { if (ref.current) drawMcText(ref.current, name, 2) }, [name])
  const inner = <canvas ref={ref} aria-label={name} />
  return onClick ? <button type="button" class="nametag nametag--btn" onClick={onClick}>{inner}</button> : <div class="nametag">{inner}</div>
}

let greeted = false // the skin waves hello once per launcher session

/** The boxed scene: dark Minecraft backdrop, name tag, 3D skin cut at the waist (click it or use the emote list) and the launch button. Signed out: a "Sign In" tag over Steve. */
export function Hero() {
  const acc = activeAccount()
  const bg = backgroundUrl(settings.value?.appearance.background ?? 'rotate')
  const [emote, setEmote] = useState<string | null>(null)
  const timer = useRef(0)
  const launchTimer = useRef(0)
  const last = useRef(-1)
  const [launchHovered, setLaunchHovered] = useState(false)
  const [launchSmash, setLaunchSmash] = useState(false)

  const play = (id: string) => {
    window.clearTimeout(timer.current)
    setEmote(null) // restart the animation if the same emote is played twice in a row
    requestAnimationFrame(() => {
      setEmote(id)
      timer.current = window.setTimeout(() => setEmote(null), (EMOTES.find((e) => e.id === id)?.ms ?? 2000) + 80)
    })
  }
  const surprise = () => {
    let i = Math.floor(Math.random() * EMOTES.length)
    if (i === last.current) i = (i + 1) % EMOTES.length
    last.current = i
    play(EMOTES[i].id)
  }
  const smashLaunch = () => {
    window.clearTimeout(launchTimer.current)
    setLaunchSmash(true)
    launchTimer.current = window.setTimeout(() => setLaunchSmash(false), 800)
  }
  useEffect(() => {
    if (greeted || settings.value?.appearance.reduceMotion) return
    greeted = true
    const t = window.setTimeout(() => play('wave'), 700)
    return () => { window.clearTimeout(t); window.clearTimeout(timer.current) }
  }, [])
  useEffect(() => () => window.clearTimeout(launchTimer.current), [])

  return (
    <section class="hero" style={bg ? { '--hero': `url("${bg}")` } : undefined}>
      <i class="hero__bg" />
      <i class="hero__shade" />
      <NameTag name={acc?.name ?? 'Sign In'} onClick={acc ? undefined : () => void signIn()} />
      <div class="emotes" role="group" aria-label="Emotes">
        <span class="emotes__label">EMOTES</span>
        {EMOTES.map((e) => <button key={e.id} type="button" class="emote" aria-pressed={emote === e.id} onClick={() => play(e.id)}>{e.label}</button>)}
      </div>
      <button type="button" class="stage" aria-label="Play a random emote" onClick={surprise}>
        <PlayerModel scale={VIEW.heroScale} bust emote={launchSmash ? 'launch-smash' : launchHovered ? 'launch-ready' : emote} guest={!acc} />
      </button>
      <LaunchButton onHover={setLaunchHovered} onPress={smashLaunch} />
    </section>
  )
}

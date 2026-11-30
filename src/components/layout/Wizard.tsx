import { Logo } from '../ui/Logo'
import { useState } from 'preact/hooks'
import { activeAccount, instances, updateSettings } from '../../lib/store'
import { CreateInstanceForm } from '../instances/CreateInstance'
import { Button } from '../ui/controls'
import { Avatar } from '../ui/Avatar'
import { signIn } from './TitleBar'

/** First-run setup: sign in → create an instance. Both steps can be skipped. */
export function Wizard() {
  const [step, setStep] = useState(0)
  const finish = () => updateSettings({ setupComplete: true })
  const acc = activeAccount()
  return (
    <div class="wizard">
      <div class="card wizard__card">
        <div class="wizard__steps">{[0, 1].map((i) => <span key={i} class={i <= step ? 'on' : ''} />)}</div>
        {step === 0 ? (
          <>
            <div class="row"><Logo size={44} /><div><h1 style={{ fontSize: '26px' }}>Welcome to Mintis</h1><p class="dim">A fast, clean launcher for modded Minecraft.</p></div></div>
            <p class="dim">Sign in with your Microsoft account to play. Mintis uses Microsoft’s official sign-in window and never sees your password.</p>
            {acc ? <div class="row card card--pad"><Avatar uuid={acc.id} size={40} /><div class="grow"><strong>{acc.name}</strong><div class="faint" style={{ fontSize: '12.5px' }}>Signed in</div></div></div> : <Button variant="primary" size="lg" onClick={signIn}>Sign in with Microsoft</Button>}
            <div class="row row--between"><Button variant="ghost" onClick={finish}>Skip setup</Button><Button variant={acc ? 'primary' : 'default'} onClick={() => setStep(1)}>{acc ? 'Continue' : 'Continue without signing in'}</Button></div>
          </>
        ) : (
          <>
            <div><h1 style={{ fontSize: '24px' }}>Create your first instance</h1><p class="dim">You can create more any time from the Versions page.</p></div>
            {instances.value.length > 0 ? <p>Created “{instances.value[0].name}”.</p> : <CreateInstanceForm initialName="My first instance" submitLabel="Create & finish" onCreated={finish} />}
            <div class="row row--between"><Button variant="ghost" onClick={() => setStep(0)}>Back</Button>{instances.value.length > 0 ? <Button variant="primary" onClick={finish}>Finish</Button> : <Button variant="ghost" onClick={finish}>Skip for now</Button>}</div>
          </>
        )}
      </div>
    </div>
  )
}

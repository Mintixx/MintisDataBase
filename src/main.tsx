import { render } from 'preact'
import '@fontsource/poppins/500.css'
import '@fontsource/poppins/600.css'
import '@fontsource/poppins/700.css'
import '@fontsource/poppins/800.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/ui.css'
import './styles/layout.css'
import './styles/views.css'
import './styles/versions.css'
import './styles/shell.css'
import './styles/play.css'
import './styles/wardrobe.css'
import './styles/browse.css'
import './styles/themes.css'
import './styles/emotes.css'
import './styles/features.css'
import { App } from './App'
import { initStore } from './lib/store'
import { installTooltips } from './lib/tooltips'

installTooltips()
render(<App />, document.getElementById('app')!)
initStore().catch((e) => {
  document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:0;padding:24px;background:#0b0d10;color:#f87171">Failed to start: ${String(e)}</pre>`)
})

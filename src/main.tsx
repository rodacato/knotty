import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { compose } from './composition'
import { App } from './ui/App'
import { AppErrorBoundary } from './ui/AppErrorBoundary'
import './ui/system/tokens.css'
import { registerPwa } from './pwa'

// Composed once: StrictMode runs the app's start twice, and a second repository would start from what was saved before the first one wrote.
let services: ReturnType<typeof compose> | null = null
const composeOnce = (options?: Parameters<typeof compose>[0]) => (services ??= compose(options))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App compose={composeOnce} />
    </AppErrorBoundary>
  </StrictMode>,
)

registerPwa('../')

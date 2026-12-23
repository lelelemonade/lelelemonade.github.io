import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import MuiCssLayerRoot from './MuiCssLayerRoot'
import './index.css'
import { initAppUpdates } from './utils/appUpdate'
import { ensureEntryHash } from './utils/pwaEntry'
import { takeManualScrollRestoration } from './utils/scroll'

takeManualScrollRestoration()
// Before React mounts — delayed load-handler rewrite flashes Home on iOS.
ensureEntryHash('/languages')
// Warm the lazy Languages chunk so Suspense doesn't flash after the hash pin.
void import('./pages/LanguagesPage')

const rootElement = document.getElementById('languages-root');

if (!rootElement) {
  throw new Error('Root element not found');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <MuiCssLayerRoot>
      <HashRouter>
        <App />
      </HashRouter>
    </MuiCssLayerRoot>
  </React.StrictMode>,
)

initAppUpdates({ serviceWorkerUrl: '/languages-sw.js' })

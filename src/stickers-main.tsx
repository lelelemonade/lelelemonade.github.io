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
// Before React mounts — same Home-flash class as languages on cold launch.
ensureEntryHash('/stickers')
void import('./pages/StickersPage')

const rootElement = document.getElementById('stickers-root');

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

initAppUpdates({ serviceWorkerUrl: '/stickers-sw.js' })

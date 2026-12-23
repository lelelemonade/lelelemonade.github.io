import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import MuiCssLayerRoot from './MuiCssLayerRoot'
import './index.css'
import { initAppUpdates } from './utils/appUpdate'
import { takeManualScrollRestoration } from './utils/scroll'

takeManualScrollRestoration()

const rootElement = document.getElementById('root');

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

// Main site: no SW; clear any legacy worker/cache and watch for new deploys.
initAppUpdates({ serviceWorkerUrl: null })

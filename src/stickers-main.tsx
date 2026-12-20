import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import './index.css'
import { initAppUpdates } from './utils/appUpdate'
import { takeManualScrollRestoration } from './utils/scroll'

takeManualScrollRestoration()

const rootElement = document.getElementById('stickers-root');

if (!rootElement) {
  throw new Error('Root element not found');
}

// Navigate to stickers route on load
window.addEventListener('load', () => {
  if (window.location.hash === '') {
    window.location.hash = '#/stickers';
  }
});

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
)

initAppUpdates({ serviceWorkerUrl: '/stickers-sw.js' })

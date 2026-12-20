import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import './index.css'
import { initAppUpdates } from './utils/appUpdate'
import { takeManualScrollRestoration } from './utils/scroll'

takeManualScrollRestoration()

const rootElement = document.getElementById('languages-root');

if (!rootElement) {
  throw new Error('Root element not found');
}

window.addEventListener('load', () => {
  if (window.location.hash === '' || window.location.hash === '#/') {
    window.location.hash = '#/languages';
  }
});

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
)

initAppUpdates({ serviceWorkerUrl: '/languages-sw.js' })

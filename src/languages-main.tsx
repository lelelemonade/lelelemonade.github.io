import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import './index.css'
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

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/languages-sw.js')
      .catch((error) => {
        console.log('SW registration failed: ', error);
      });
  });
}

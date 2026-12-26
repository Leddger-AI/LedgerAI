import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/outfit/wght.css'
import './styles/tokens.css'
import './index.css'
import App from './App.jsx'
import { loadFront } from './landing/front.js'
import ErrorScreen from './components/ErrorScreen.jsx'

const root = document.getElementById('root')
const app = (
  <StrictMode>
    <ErrorScreen>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorScreen>
  </StrictMode>
)
// The front page is already there (scripts/prerender.mjs); React only takes it over.
if (root.hasChildNodes() && window.location.pathname === '/') loadFront().catch(() => {}).then(() => hydrateRoot(root, app))
else createRoot(root).render(app)

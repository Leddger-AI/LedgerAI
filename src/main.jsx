import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/outfit/wght.css'
import './styles/tokens.css'
import './index.css'
import App from './App.jsx'
import ErrorScreen from './components/ErrorScreen.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorScreen>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorScreen>
  </StrictMode>,
)

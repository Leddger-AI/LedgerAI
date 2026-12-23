import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import ErrorScreen from './components/ErrorScreen.jsx'
import Feedback from './components/Feedback.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorScreen>
      <BrowserRouter>
        <App />
        <Feedback />
      </BrowserRouter>
    </ErrorScreen>
  </StrictMode>,
)

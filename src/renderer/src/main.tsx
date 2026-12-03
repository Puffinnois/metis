import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { applyLeague } from './lib/stats/league'
import { applyTheme, savedTheme } from './lib/theme'

// Before the first render, so the page never flashes the other theme or another league's style.
applyTheme(savedTheme())
applyLeague()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)

import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AppearanceProvider } from './components/settings/AppearanceProvider'
import { api } from './lib/api'
import { applyToRoot, resolveAppearance, systemPrefs } from './lib/appearance'

// The preload marked the root before the first paint and carried 1.4's theme over (D58); this marks
// it again from the same options, in case the page started without the preload's marks.
const initial = api.appearance.initial()
applyToRoot(resolveAppearance(initial, systemPrefs()))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppearanceProvider initial={initial}>
      <App />
    </AppearanceProvider>
  </StrictMode>
)

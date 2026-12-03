import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AppearanceProvider } from './components/settings/AppearanceProvider'
import { api } from './lib/api'
import {
  applyToRoot,
  LEGACY_THEME_KEY,
  resolveAppearance,
  startingAppearance,
  systemPrefs
} from './lib/appearance'

// Before the first render, so the page never flashes other options; a 1.4 profile's theme is
// carried into metis.db here, once.
const initial = startingAppearance(
  () => api.appearance.initial(),
  () => localStorage.getItem(LEGACY_THEME_KEY),
  (patch) => void api.appearance.set(patch).catch(() => undefined)
)
applyToRoot(resolveAppearance(initial, systemPrefs()))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppearanceProvider initial={initial}>
      <App />
    </AppearanceProvider>
  </StrictMode>
)

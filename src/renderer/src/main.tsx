import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AppearanceProvider } from './components/settings/AppearanceProvider'
import { api } from './lib/api'
import { applyToRoot, resolveAppearance, systemPrefs } from './lib/appearance'
import { applyLeague } from './lib/stats/league'

// The preload marked the root before the first paint and carried 1.4's theme over (D58); this marks
// it again from the same options, in case the page started without the preload's marks. The league
// is marked too before the first render, so the page never shows another league's style.
const initial = api.appearance.initial()
applyToRoot(resolveAppearance(initial, systemPrefs()))
applyLeague()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppearanceProvider initial={initial} keptAtStart={api.appearance.kept}>
      <App />
    </AppearanceProvider>
  </StrictMode>
)

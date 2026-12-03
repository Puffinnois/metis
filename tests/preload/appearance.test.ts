// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

// The row the main process answers; a test may change its theme.
const row = vi.hoisted(() => ({
  theme: 'light' as string | null,
  intensity: 'immersive',
  shine: null,
  motion: null,
  leagueStyles: null
}))
vi.mock('electron', () => ({
  ipcRenderer: {
    sendSync: () => ({ ...row }),
    invoke: () => Promise.resolve()
  }
}))

// jsdom has no matchMedia; the system asks for light and full motion.
window.matchMedia = ((query: string) => ({ matches: false, media: query })) as never

const { appearanceAtStart } = await import('../../src/preload/appearance')

const root = document.documentElement

afterEach(() => {
  localStorage.clear()
  root.removeAttribute('data-league')
  root.removeAttribute('data-intensity')
  root.removeAttribute('data-theme')
  root.classList.remove('dark')
  row.theme = 'light'
})

describe('the preload marks the root before the first paint (T1905)', () => {
  it('names the league left on screen, so its style is the first painted', () => {
    localStorage.setItem('metis.league', 'ncaaw')
    appearanceAtStart()
    expect(root.dataset.league).toBe('ncaaw')
    expect(root.dataset.intensity).toBe('immersive')
  })

  it('names the default league when none, or one not in the registry, is saved', () => {
    appearanceAtStart()
    expect(root.dataset.league).toBe('nba')
    localStorage.setItem('metis.league', 'nfl')
    appearanceAtStart()
    expect(root.dataset.league).toBe('nba')
  })

  it('names the theme drawn, Grey a light one without the class `dark` (T1911)', () => {
    appearanceAtStart()
    expect(root.dataset.theme).toBe('light')
    expect(root.classList.contains('dark')).toBe(false)
    row.theme = 'dark'
    appearanceAtStart()
    expect(root.dataset.theme).toBe('dark')
    expect(root.classList.contains('dark')).toBe(true)
    row.theme = 'grey'
    appearanceAtStart()
    expect(root.dataset.theme).toBe('grey')
    expect(root.classList.contains('dark')).toBe(false)
  })
})

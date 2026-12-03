// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  ipcRenderer: {
    sendSync: () => ({
      theme: 'light',
      intensity: 'immersive',
      shine: null,
      motion: null,
      leagueStyles: null
    }),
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
})

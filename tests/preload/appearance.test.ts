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
const invoke = vi.hoisted(() => vi.fn())
vi.mock('electron', () => ({
  ipcRenderer: {
    sendSync: () => ({ ...row }),
    invoke
  }
}))

// jsdom has no matchMedia; the system asks for light and full motion.
window.matchMedia = ((query: string) => ({ matches: false, media: query })) as never

const { appearanceAtStart, appearanceKept } = await import('../../src/preload/appearance')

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

  it('knows what metis.db answered: the carried theme only once it is kept (review of 181)', async () => {
    row.theme = null
    localStorage.setItem('metis.theme', 'dark')
    invoke.mockRejectedValueOnce(new Error('database is locked'))
    expect(appearanceAtStart().theme).toBe('dark')
    await Promise.resolve()
    expect((await appearanceKept()).theme).toBeNull()
    let answer: (r: object) => void = () => undefined
    invoke.mockImplementationOnce(
      (_c: string, patch: object) =>
        new Promise((resolve) => (answer = () => resolve({ ...row, ...patch })))
    )
    appearanceAtStart()
    // Asked while the keep is on its way, it answers once the keep has: the carried theme.
    const asked = appearanceKept()
    answer({})
    expect((await asked).theme).toBe('dark')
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

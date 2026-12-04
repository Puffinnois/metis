// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import {
  applyToRoot,
  carriedTheme,
  effectiveMotion,
  motionNote,
  notSavedLine,
  resolveAppearance,
  rootAttributes,
  startingAppearance,
  themeNote,
  themeOnScreen,
  toggledTheme,
  withPatch
} from '@/lib/appearance'
import { NOTHING_CHOSEN, type StoredAppearance } from '@shared/appearance'

const light = { dark: false, reducedMotion: false }
const darkReduced = { dark: true, reducedMotion: true }
const chosen = (over: Partial<StoredAppearance>): StoredAppearance => ({
  ...NOTHING_CHOSEN,
  ...over
})

describe('the appearance as applied (D58)', () => {
  it('is light, Vivid, shine on and league styles on when nothing is chosen, motion left to the system', () => {
    expect(resolveAppearance(NOTHING_CHOSEN, darkReduced)).toEqual({
      theme: 'light',
      intensity: 'vivid',
      shine: true,
      motion: null,
      leagueStyles: true
    })
  })

  it('follows the system’s colour scheme only while the theme is `system`', () => {
    expect(resolveAppearance(chosen({ theme: 'system' }), darkReduced).theme).toBe('dark')
    expect(resolveAppearance(chosen({ theme: 'system' }), light).theme).toBe('light')
    expect(resolveAppearance(chosen({ theme: 'light' }), darkReduced).theme).toBe('light')
    expect(resolveAppearance(chosen({ theme: 'dark' }), light).theme).toBe('dark')
  })

  it('draws Grey only when chosen, whatever the system says (T1911)', () => {
    expect(resolveAppearance(chosen({ theme: 'grey' }), light).theme).toBe('grey')
    expect(resolveAppearance(chosen({ theme: 'grey' }), darkReduced).theme).toBe('grey')
    // The system chooses between Light and Dark only.
    for (const system of [light, darkReduced])
      expect(resolveAppearance(chosen({ theme: 'system' }), system).theme).not.toBe('grey')
    // A theme this build does not know (written by a later one) draws the default.
    expect(
      resolveAppearance(chosen({ theme: 'sepia' as StoredAppearance['theme'] }), darkReduced).theme
    ).toBe('light')
  })

  it('follows the system’s reduced motion until motion is chosen, and not after', () => {
    expect(effectiveMotion(NOTHING_CHOSEN, darkReduced)).toBe('reduced')
    expect(effectiveMotion(NOTHING_CHOSEN, light)).toBe('full')
    expect(effectiveMotion(chosen({ motion: 'full' }), darkReduced)).toBe('full')
    expect(effectiveMotion(chosen({ motion: 'off' }), light)).toBe('off')
    expect(motionNote(NOTHING_CHOSEN)).toBe('Your system’s setting is followed until you choose.')
    expect(motionNote(chosen({ motion: 'full' }))).toBe(
      'Chosen here. Your system’s setting is no longer followed.'
    )
  })

  it('sets the root’s marks as the contract with the league styles states', () => {
    expect(rootAttributes(resolveAppearance(NOTHING_CHOSEN, light))).toEqual({
      'data-theme': 'light',
      'data-intensity': 'vivid',
      'data-shine': 'on',
      'data-motion': null,
      'data-league-styles': 'on'
    })
    const root = document.createElement('html')
    root.setAttribute('data-motion', 'off')
    applyToRoot(
      resolveAppearance(
        chosen({ theme: 'dark', intensity: 'immersive', shine: false, leagueStyles: false }),
        light
      ),
      root
    )
    expect(root.classList.contains('dark')).toBe(true)
    expect(root.getAttribute('data-theme')).toBe('dark')
    expect(root.getAttribute('data-intensity')).toBe('immersive')
    expect(root.getAttribute('data-shine')).toBe('off')
    expect(root.getAttribute('data-league-styles')).toBe('off')
    // No motion chosen: the attribute is removed, so main.css's media query decides.
    expect(root.hasAttribute('data-motion')).toBe(false)
    applyToRoot(resolveAppearance(chosen({ theme: 'light', motion: 'reduced' }), light), root)
    expect(root.classList.contains('dark')).toBe(false)
    expect(root.getAttribute('data-theme')).toBe('light')
    expect(root.getAttribute('data-motion')).toBe('reduced')
    // Grey is a light theme: no class `dark`, so no `dark:` variant applies, and its own mark.
    applyToRoot(resolveAppearance(chosen({ theme: 'dark' }), light), root)
    applyToRoot(resolveAppearance(chosen({ theme: 'grey' }), darkReduced), root)
    expect(root.classList.contains('dark')).toBe(false)
    expect(root.getAttribute('data-theme')).toBe('grey')
  })

  it('writes only the marks that change, so the start does not restyle the page again (T1909)', () => {
    const root = document.createElement('html')
    const shown = resolveAppearance(chosen({ theme: 'dark', motion: 'reduced' }), light)
    applyToRoot(shown, root)
    const set = vi.spyOn(root, 'setAttribute')
    const removed = vi.spyOn(root, 'removeAttribute')
    applyToRoot(shown, root)
    expect(set).not.toHaveBeenCalled()
    expect(removed).not.toHaveBeenCalled()
    applyToRoot(resolveAppearance(chosen({ theme: 'dark' }), light), root)
    expect(set).not.toHaveBeenCalled()
    expect(removed).toHaveBeenCalledWith('data-motion')
    expect(root.getAttribute('data-theme')).toBe('dark')
  })

  it('toggles from the theme as shown through Light, Grey and Dark, choosing it outright', () => {
    expect(toggledTheme(NOTHING_CHOSEN, darkReduced)).toBe('grey')
    expect(toggledTheme(chosen({ theme: 'light' }), light)).toBe('grey')
    expect(toggledTheme(chosen({ theme: 'grey' }), light)).toBe('dark')
    expect(toggledTheme(chosen({ theme: 'dark' }), light)).toBe('light')
    // From the system's, the next after the theme it shows now.
    expect(toggledTheme(chosen({ theme: 'system' }), darkReduced)).toBe('light')
    expect(toggledTheme(chosen({ theme: 'system' }), light)).toBe('grey')
    // Three presses come back to where they started.
    let stored = chosen({ theme: 'light' })
    for (let i = 0; i < 3; i++) stored = withPatch(stored, { theme: toggledTheme(stored, light) })
    expect(stored.theme).toBe('light')
  })

  it('says what the theme follows', () => {
    expect(themeNote(chosen({ theme: 'system' }), darkReduced)).toBe(
      'Following your system: dark now.'
    )
    expect(themeNote(chosen({ theme: 'dark' }), light)).toBe(
      'Light, grey and dark are all complete.'
    )
    expect(withPatch(NOTHING_CHOSEN, { shine: false }).shine).toBe(false)
  })
})

describe('the theme of a 1.4 profile', () => {
  it('is carried over once, only while metis.db has none, and only a value 1.4 wrote', () => {
    expect(carriedTheme(NOTHING_CHOSEN, 'dark')).toBe('dark')
    expect(carriedTheme(NOTHING_CHOSEN, 'light')).toBe('light')
    expect(carriedTheme(NOTHING_CHOSEN, null)).toBeNull()
    expect(carriedTheme(NOTHING_CHOSEN, 'sepia')).toBeNull()
    expect(carriedTheme(chosen({ theme: 'light' }), 'dark')).toBeNull()
  })

  it('is kept in metis.db at start, and 1.4’s key removed once it has been kept', async () => {
    const keep = vi.fn(async () => undefined)
    const forget = vi.fn()
    const got = startingAppearance(
      () => NOTHING_CHOSEN,
      () => 'dark',
      keep,
      forget
    )
    expect(got.theme).toBe('dark')
    expect(keep).toHaveBeenCalledWith({ theme: 'dark' })
    await vi.waitFor(() => expect(forget).toHaveBeenCalledTimes(1))
    // Next start: metis.db has it, nothing is carried again.
    const again = vi.fn(async () => undefined)
    expect(
      startingAppearance(
        () => got,
        () => 'light',
        again,
        forget
      ).theme
    ).toBe('dark')
    expect(again).not.toHaveBeenCalled()
  })

  it('keeps 1.4’s key when the carried theme could not be kept', async () => {
    const forget = vi.fn()
    const got = startingAppearance(
      () => NOTHING_CHOSEN,
      () => 'dark',
      async () => Promise.reject(new Error('database is locked')),
      forget
    )
    expect(got.theme).toBe('dark')
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(forget).not.toHaveBeenCalled()
  })

  it('carries nothing and writes nothing when metis.db could not be read', () => {
    const keep = vi.fn(async () => undefined)
    const forget = vi.fn()
    // The main process says so: the user may have chosen a theme it could not read.
    expect(
      startingAppearance(
        () => ({ ...NOTHING_CHOSEN, unreadable: true }),
        () => 'dark',
        keep,
        forget
      )
    ).toEqual(NOTHING_CHOSEN)
    // Or no answer at all.
    expect(
      startingAppearance(
        () => {
          throw new Error('no answer')
        },
        () => 'dark',
        keep,
        forget
      )
    ).toEqual(NOTHING_CHOSEN)
    expect(keep).not.toHaveBeenCalled()
    expect(forget).not.toHaveBeenCalled()
  })

  it('starts from what was read when the storage cannot be read', () => {
    const keep = vi.fn(async () => undefined)
    const got = startingAppearance(
      () => ({ ...NOTHING_CHOSEN, intensity: 'subtle' }),
      () => {
        throw new Error('no storage')
      },
      keep,
      vi.fn()
    )
    expect(got).toEqual({ ...NOTHING_CHOSEN, intensity: 'subtle' })
    expect(keep).not.toHaveBeenCalled()
  })
})

describe('a change that could not be kept', () => {
  it('says why in one line, without Electron’s wrapping', () => {
    expect(
      notSavedLine(
        new Error("Error invoking remote method 'appearance:set': Error: database is locked")
      )
    ).toBe('Not saved: database is locked')
    expect(
      notSavedLine(
        new Error("Error invoking remote method 'appearance:set': SqliteError: disk I/O error")
      )
    ).toBe('Not saved: disk I/O error')
    expect(notSavedLine(undefined)).toBe('Not saved: metis.db did not answer.')
  })
})

describe('the theme on screen, as the dev notes record it (review of 184)', () => {
  it('reads data-theme, so Grey is not taken for light', () => {
    const root = document.createElement('html')
    root.setAttribute('data-theme', 'grey')
    expect(themeOnScreen(root)).toBe('grey')
    root.setAttribute('data-theme', 'dark')
    expect(themeOnScreen(root)).toBe('dark')
  })
  it('falls back to the class where data-theme is missing or unknown', () => {
    const root = document.createElement('html')
    expect(themeOnScreen(root)).toBe('light')
    root.classList.add('dark')
    root.setAttribute('data-theme', 'sepia')
    expect(themeOnScreen(root)).toBe('dark')
  })
})

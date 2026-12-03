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
      dark: false,
      intensity: 'vivid',
      shine: true,
      motion: null,
      leagueStyles: true
    })
  })

  it('follows the system’s colour scheme only while the theme is `system`', () => {
    expect(resolveAppearance(chosen({ theme: 'system' }), darkReduced).dark).toBe(true)
    expect(resolveAppearance(chosen({ theme: 'system' }), light).dark).toBe(false)
    expect(resolveAppearance(chosen({ theme: 'light' }), darkReduced).dark).toBe(false)
    expect(resolveAppearance(chosen({ theme: 'dark' }), light).dark).toBe(true)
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
    expect(root.getAttribute('data-intensity')).toBe('immersive')
    expect(root.getAttribute('data-shine')).toBe('off')
    expect(root.getAttribute('data-league-styles')).toBe('off')
    // No motion chosen: the attribute is removed, so main.css's media query decides.
    expect(root.hasAttribute('data-motion')).toBe(false)
    applyToRoot(resolveAppearance(chosen({ theme: 'light', motion: 'reduced' }), light), root)
    expect(root.classList.contains('dark')).toBe(false)
    expect(root.getAttribute('data-motion')).toBe('reduced')
  })

  it('toggles from the theme as shown, choosing it outright', () => {
    expect(toggledTheme(NOTHING_CHOSEN, darkReduced)).toBe('dark')
    expect(toggledTheme(chosen({ theme: 'system' }), darkReduced)).toBe('light')
    expect(toggledTheme(chosen({ theme: 'dark' }), light)).toBe('light')
  })

  it('says what the theme follows', () => {
    expect(themeNote(chosen({ theme: 'system' }), darkReduced)).toBe(
      'Following your system: dark now.'
    )
    expect(themeNote(chosen({ theme: 'dark' }), light)).toBe('Light and dark are both complete.')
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

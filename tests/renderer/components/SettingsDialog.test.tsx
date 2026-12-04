// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AppearanceProvider } from '@/components/settings/AppearanceProvider'
import { SettingsButton } from '@/components/settings/SettingsDialog'
import { api } from '@/lib/api'
import { PicturesContext } from '@/lib/picturesState'
import { NOTHING_CHOSEN, type StoredAppearance } from '@shared/appearance'

vi.mock('@/lib/api', () => ({
  api: {
    appearance: { set: vi.fn() },
    pictures: { set: vi.fn() }
  }
}))
const setAppearance = vi.mocked(api.appearance.set)
const setPictures = vi.mocked(api.pictures.set)

let kept: StoredAppearance
beforeEach(() => {
  kept = { ...NOTHING_CHOSEN }
  setAppearance.mockReset()
  setAppearance.mockImplementation(async (patch) => (kept = { ...kept, ...patch }))
  setPictures.mockReset()
  setPictures.mockResolvedValue({ on: false, available: true })
  const root = document.documentElement
  root.className = ''
  for (const a of ['data-intensity', 'data-shine', 'data-motion', 'data-league-styles']) {
    root.removeAttribute(a)
  }
})
afterEach(cleanup)

function open(
  onOpenData = vi.fn(),
  initial: StoredAppearance = NOTHING_CHOSEN,
  keptAtStart?: () => Promise<StoredAppearance>
): ReturnType<typeof vi.fn> {
  render(
    <PicturesContext.Provider value={{ on: true, available: true }}>
      <AppearanceProvider initial={initial} keptAtStart={keptAtStart}>
        <SettingsButton onOpenData={onOpenData} />
      </AppearanceProvider>
    </PicturesContext.Provider>
  )
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  return onOpenData
}

const root = (): HTMLElement => document.documentElement

describe('the Settings dialog (D58)', () => {
  it('opens on its Appearance tab with the defaults', () => {
    open()
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Appearance' }).getAttribute('aria-selected')).toBe(
      'true'
    )
    expect(screen.getAllByRole('tab')).toHaveLength(1)
    const intensity = screen.getByRole('radiogroup', { name: 'Colour intensity' })
    expect(intensity.querySelector('[aria-checked="true"]')?.textContent).toContain('Vivid')
    expect(screen.getByRole('switch', { name: 'Shine' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('switch', { name: 'League styles' }).getAttribute('aria-checked')).toBe(
      'true'
    )
    expect(screen.getByText('Your system’s setting is followed until you choose.')).toBeTruthy()
    expect(root().getAttribute('data-intensity')).toBe('vivid')
    expect(root().hasAttribute('data-motion')).toBe(false)
    expect(screen.queryByRole('button', { name: /save/i })).toBeNull()
  })

  it('applies each choice at once and keeps it', () => {
    open()
    fireEvent.click(screen.getByRole('radio', { name: /Dark/ }))
    expect(root().classList.contains('dark')).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: /Immersive/ }))
    expect(root().getAttribute('data-intensity')).toBe('immersive')
    fireEvent.click(screen.getByRole('switch', { name: 'Shine' }))
    expect(root().getAttribute('data-shine')).toBe('off')
    fireEvent.click(screen.getByRole('radio', { name: 'Off' }))
    expect(root().getAttribute('data-motion')).toBe('off')
    expect(
      screen.getByText('Chosen here. Your system’s setting is no longer followed.')
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: 'League styles' }))
    expect(root().getAttribute('data-league-styles')).toBe('off')
    expect(setAppearance.mock.calls.map((c) => c[0])).toEqual([
      { theme: 'dark' },
      { intensity: 'immersive' },
      { shine: false },
      { motion: 'off' },
      { leagueStyles: false }
    ])
  })

  it('turns pictures off through D57’s switch, and opens the Data panel from its footer', () => {
    const onOpenData = open()
    fireEvent.click(screen.getByRole('switch', { name: 'Pictures' }))
    expect(setPictures).toHaveBeenCalledWith(false)
    expect(screen.getByText(/fetched from ESPN's image host/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Data panel/ }))
    expect(onOpenData).toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('puts the screen back to what metis.db holds when a change cannot be kept, and says so', async () => {
    open()
    setAppearance.mockImplementationOnce(async () =>
      Promise.reject(
        new Error("Error invoking remote method 'appearance:set': Error: database is locked")
      )
    )
    fireEvent.click(screen.getByRole('radio', { name: /Dark/ }))
    expect(root().classList.contains('dark')).toBe(true)
    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Not saved: database is locked'
    )
    expect(root().classList.contains('dark')).toBe(false)
    expect(screen.getByRole('radio', { name: /Light/ }).getAttribute('aria-checked')).toBe('true')
    // The next change kept clears the line.
    fireEvent.click(screen.getByRole('radio', { name: /Immersive/ }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(root().getAttribute('data-intensity')).toBe('immersive')
  })

  it('writes the option shown checked when it is clicked, so a default can be chosen (review of 181)', () => {
    open()
    // Nothing chosen: Light, Vivid and the system's motion (full here) are shown checked.
    fireEvent.click(screen.getByRole('radio', { name: /Light/ }))
    fireEvent.click(screen.getByRole('radio', { name: /Vivid/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Full' }))
    expect(setAppearance.mock.calls.map((c) => c[0])).toEqual([
      { theme: 'light' },
      { intensity: 'vivid' },
      { motion: 'full' }
    ])
    // Another option is written once, not twice.
    fireEvent.click(screen.getByRole('radio', { name: /Grey/ }))
    expect(setAppearance.mock.calls.slice(3).map((c) => c[0])).toEqual([{ theme: 'grey' }])
  })

  it('opens again without the "Not saved" line of an earlier visit (review of 181)', async () => {
    open()
    setAppearance.mockImplementationOnce(async () =>
      Promise.reject(new Error('database is locked'))
    )
    fireEvent.click(screen.getByRole('radio', { name: /Dark/ }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close settings' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('restores only what metis.db answered, not a carried theme it never kept (review of 181)', async () => {
    // 1.4's dark was carried on screen, but its keep failed: metis.db holds no theme.
    open(vi.fn(), { ...NOTHING_CHOSEN, theme: 'dark' }, async () => ({ ...NOTHING_CHOSEN }))
    expect(root().classList.contains('dark')).toBe(true)
    setAppearance.mockImplementationOnce(async () =>
      Promise.reject(new Error('database is locked'))
    )
    fireEvent.click(screen.getByRole('radio', { name: /Immersive/ }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    await waitFor(() => expect(root().classList.contains('dark')).toBe(false))
    expect(root().getAttribute('data-intensity')).toBe('vivid')
  })

  it('waits for the carried theme’s keep before putting the screen back (review of 184)', async () => {
    // 1.4's dark is on its way to metis.db when the first change fails; the keep then succeeds.
    let keepAnswers: (row: StoredAppearance) => void = () => undefined
    const keep = new Promise<StoredAppearance>((resolve) => (keepAnswers = resolve))
    open(vi.fn(), { ...NOTHING_CHOSEN, theme: 'dark' }, () => keep)
    setAppearance.mockImplementationOnce(async () =>
      Promise.reject(new Error('database is locked'))
    )
    fireEvent.click(screen.getByRole('radio', { name: /Immersive/ }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    // Not put back to Light while the keep is unanswered.
    expect(root().classList.contains('dark')).toBe(true)
    await act(async () => keepAnswers({ ...NOTHING_CHOSEN, theme: 'dark' }))
    expect(root().classList.contains('dark')).toBe(true)
    expect(root().getAttribute('data-intensity')).toBe('vivid')
  })

  it('opens without a "Not saved" line heard while it was shut (review of 184)', async () => {
    open()
    // A save that fails only after the dialog is shut (Esc straight after a choice).
    let fail: (err: Error) => void = () => undefined
    setAppearance.mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = reject)))
    fireEvent.click(screen.getByRole('radio', { name: /Dark/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Close settings' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await act(async () => fail(new Error('database is locked')))
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    // A failure while it is open still shows.
    setAppearance.mockImplementationOnce(async () =>
      Promise.reject(new Error('database is locked'))
    )
    fireEvent.click(screen.getByRole('radio', { name: /Dark/ }))
    expect(await screen.findByRole('alert')).toBeTruthy()
  })

  it('puts only the latest change’s answer on screen', async () => {
    open()
    const answers: Array<() => void> = []
    setAppearance.mockImplementation(
      (patch) =>
        new Promise((resolve) => {
          answers.push(() => resolve((kept = { ...kept, ...patch })))
        })
    )
    fireEvent.click(screen.getByRole('radio', { name: /Immersive/ }))
    fireEvent.click(screen.getByRole('radio', { name: /Subtle/ }))
    expect(root().getAttribute('data-intensity')).toBe('subtle')
    // The first answer (Immersive) comes while the second is on its way: it is not drawn.
    const seen: string[] = []
    const watch = new MutationObserver(() => seen.push(root().getAttribute('data-intensity') ?? ''))
    watch.observe(root(), { attributes: true, attributeFilter: ['data-intensity'] })
    await act(async () => answers[0]())
    expect(root().getAttribute('data-intensity')).toBe('subtle')
    await act(async () => answers[1]())
    watch.disconnect()
    expect(seen).not.toContain('immersive')
    expect(root().getAttribute('data-intensity')).toBe('subtle')
  })

  it('is one Tab stop a group, the arrow keys choosing, and the tab linked to its panel', async () => {
    open()
    const theme = screen.getByRole('radiogroup', { name: 'Theme' })
    const radios = within(theme).getAllByRole('radio')
    // One Tab stop: the group, which hands the focus to its checked option.
    expect(theme.getAttribute('tabindex')).toBe('0')
    expect(radios.map((r) => r.getAttribute('tabindex'))).toEqual(['-1', '-1', '-1', '-1'])
    radios[0].focus()
    fireEvent.keyDown(radios[0], { key: 'ArrowRight' })
    // Light, then Grey (T1911): a light theme, so the root takes its mark and not the class `dark`.
    await waitFor(() => expect(root().getAttribute('data-theme')).toBe('grey'))
    expect(root().classList.contains('dark')).toBe(false)
    expect(document.activeElement).toBe(radios[1])
    const tab = screen.getByRole('tab', { name: 'Appearance' })
    const panel = screen.getByRole('tabpanel', { name: 'Appearance' })
    expect(tab.getAttribute('aria-controls')).toBe(panel.id)
    expect(panel.getAttribute('aria-labelledby')).toBe(tab.id)
  })

  it('is drawn in the neutral Metis style in every league', () => {
    open()
    expect(screen.getByRole('dialog').classList.contains('metis-style')).toBe(true)
    // The scope gives back the neutral accent, type and radius over any league's.
    const css = readFileSync(resolve('src/renderer/src/assets/main.css'), 'utf8')
    const scope = /^\.metis-style \{([^}]*)\}/m.exec(css)?.[1] ?? ''
    for (const token of [
      '--cobalt:',
      '--on-cobalt:',
      '--lg-accent:',
      '--lg-display:',
      '--lg-radius:'
    ]) {
      expect(scope).toContain(token)
    }
    expect(scope).toContain('var(--cobalt-base)')
  })
})

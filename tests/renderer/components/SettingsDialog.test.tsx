// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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

function open(onOpenData = vi.fn()): ReturnType<typeof vi.fn> {
  render(
    <PicturesContext.Provider value={{ on: true, available: true }}>
      <AppearanceProvider initial={NOTHING_CHOSEN}>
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
})

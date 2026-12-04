// @vitest-environment jsdom
import { startTransition, useLayoutEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from '@/App'
import { HistoryButtons } from '@/components/stats/HistoryButtons'
import { setLeague, useLeague } from '@/lib/stats/league'
import type { NavLocation } from '@/lib/navHistory'
import type { StatsFocus } from '@/screens/stats/StatsApp'
import type { ShellHistory } from '@/components/stats/StatsNav'

vi.mock('@/lib/api', () => ({
  api: {
    leagues: { onScreen: vi.fn(async () => undefined) },
    places: { initial: vi.fn(() => ({})) },
    app: { version: vi.fn(async () => '1.4.1') }
  }
}))
const { through } = vi.hoisted(() => ({
  through: ({ children }: { children: React.ReactNode }): React.ReactNode => children
}))
vi.mock('@/components/pictures/PicturesProvider', () => ({ PicturesProvider: through }))
vi.mock('@/components/dev/DevTools', () => ({ DevTools: through }))
vi.mock('@/components/UpdateDialog', () => ({ UpdateDialog: () => null }))
vi.mock('@/screens/stats/FavouritesProvider', () => ({ FavouritesProvider: through }))
vi.mock('@/lib/useUpdateState', () => ({ useUpdateState: () => null }))
vi.mock('@/lib/appearance', () => ({
  useAppearance: () => ({ set: vi.fn(), stored: {}, system: 'light' }),
  toggledTheme: () => 'grey'
}))

/** Every page a shell drew, in order: `league:what`. */
let drawn: string[] = []
let openPage: (to: NavLocation) => void = () => undefined

/**
 * The shell, as far as the history sees it: built for the league on screen (App keys it by league),
 * it shows the page it was asked for, else the league's kept screen (the home here), and reports what
 * it shows in a layout effect, as StatsApp does.
 */
vi.mock('@/screens/stats/StatsApp', () => ({
  StatsApp: function Shell(props: {
    focus: StatsFocus | null
    onLocation: (l: NavLocation) => void
    history: ShellHistory
    onOpenPage: (to: NavLocation) => void
  }) {
    const league = useLeague().id
    const asked = props.focus?.location.league === league ? props.focus.location : null
    const page: NavLocation = asked ?? { league, screen: 'home', team: null, player: null }
    const what = page.player?.id ?? page.screen
    drawn.push(`${league}:${what}`)
    openPage = props.onOpenPage
    const { onLocation } = props
    useLayoutEffect(() => {
      onLocation({ ...page, title: `${league} ${what}` })
      // The page is the league and what it shows.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [league, what, onLocation])
    return <HistoryButtons {...props.history} />
  }
}))

const player = (league: 'nba' | 'wnba', id: string): NavLocation => ({
  league,
  screen: 'player',
  team: null,
  player: { id, position: null }
})

afterEach(() => {
  cleanup()
  act(() => setLeague('nba'))
  drawn = []
})

/** A pointer's click, as Chromium sends it: a detail of 1. */
const pointerClick = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}`) }), { detail: 1 })
}

describe('a page of another league, opened from a press or the history (T1909 review)', () => {
  it('opens in one step from inside a transition: one history entry, no other page drawn', async () => {
    render(<App />)
    act(() => openPage(player('nba', 'luka')))
    drawn = []
    // The Favourites page's other-league row acts on the press, inside a transition.
    act(() => startTransition(() => openPage(player('wnba', 'aja'))))
    expect(drawn.filter((d) => d.startsWith('wnba:'))).toEqual(
      drawn.filter((d) => d.startsWith('wnba:')).map(() => 'wnba:aja')
    )
    // Back goes to the NBA player, not to a WNBA home recorded on the way.
    pointerClick('Back')
    await act(async () => undefined)
    expect(drawn.at(-1)).toBe('nba:luka')
  })

  it('Back and Forward by pointer across leagues keep the history as it was', async () => {
    render(<App />)
    act(() => openPage(player('nba', 'luka')))
    act(() => openPage(player('wnba', 'aja')))
    drawn = []
    pointerClick('Back')
    await act(async () => undefined)
    // The NBA player again, and no NBA home drawn between.
    expect(drawn).not.toContain('nba:home')
    expect(drawn.at(-1)).toBe('nba:luka')
    expect(screen.getByRole('button', { name: /^Forward/ }).hasAttribute('disabled')).toBe(false)
    drawn = []
    pointerClick('Forward')
    await act(async () => undefined)
    expect(drawn).not.toContain('wnba:home')
    expect(drawn.at(-1)).toBe('wnba:aja')
    // Three pages, as before Back: the NBA home, the NBA player, the WNBA player.
    expect(screen.getByRole('button', { name: /^Forward/ }).hasAttribute('disabled')).toBe(true)
    pointerClick('Back')
    await act(async () => undefined)
    pointerClick('Back')
    await act(async () => undefined)
    expect(drawn.at(-1)).toBe('nba:home')
    expect(screen.getByRole('button', { name: /^Back/ }).hasAttribute('disabled')).toBe(true)
  })
})

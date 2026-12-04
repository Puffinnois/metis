// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import {
  backList,
  cameFrom,
  canBack,
  canForward,
  EMPTY_HISTORY,
  HISTORY_LIMIT,
  historyGesture,
  LIST_LIMIT,
  moved,
  replaced,
  scrolled,
  shown,
  useHistory,
  type NavHistory,
  type NavLocation
} from '@/lib/navHistory'

const page = (screen: 'home' | 'games' | 'players' | 'standings'): NavLocation => ({
  league: 'nba',
  screen,
  team: null,
  player: null
})
const player = (id: string, position: 'G' | null = null): NavLocation => ({
  league: 'nba',
  screen: 'player',
  team: null,
  player: { id, position }
})
const scope = (season: number) =>
  ({ season, seasonType: 'regular', range: { kind: 'season' } }) as const

/** Shows each page in turn, each reached from the page before. */
const walk = (...pages: NavLocation[]): NavHistory =>
  pages.reduce<NavHistory>((h, p) => shown(h, p, 'page'), EMPTY_HISTORY)

const screens = (h: NavHistory): string[] => h.entries.map((e) => e.player?.id ?? e.screen)

describe('the history model (T1914)', () => {
  it('puts each new page after the one on screen', () => {
    const h = walk(page('home'), page('players'), player('1'))
    expect(screens(h)).toEqual(['home', 'players', '1'])
    expect(h.index).toBe(2)
    expect(canBack(h)).toBe(true)
    expect(canForward(h)).toBe(false)
  })

  it('goes back and forward without adding the page it lands on', () => {
    let h = walk(page('home'), page('players'), player('1'))
    h = moved(h, 1)!
    // The page landed on reports itself: the same page, no new entry.
    h = shown(h, page('players'), 'page')
    expect(h.index).toBe(1)
    expect(canForward(h)).toBe(true)
    h = moved(h, 2)!
    h = shown(h, player('1'), 'page')
    expect(screens(h)).toEqual(['home', 'players', '1'])
    expect(canForward(h)).toBe(false)
  })

  it('drops the pages ahead when a new page is opened after going back', () => {
    let h = walk(page('home'), page('players'), player('1'), player('2'))
    h = moved(h, 1)!
    h = shown(h, page('players'), 'page')
    h = shown(h, player('3'), 'page')
    expect(screens(h)).toEqual(['home', 'players', '3'])
    expect(canForward(h)).toBe(false)
  })

  it(`keeps the last ${HISTORY_LIMIT} pages`, () => {
    const h = walk(...Array.from({ length: HISTORY_LIMIT + 7 }, (_, i) => player(`p${i}`)))
    expect(h.entries).toHaveLength(HISTORY_LIMIT)
    expect(h.entries[0].player?.id).toBe('p7')
    expect(h.index).toBe(HISTORY_LIMIT - 1)
  })

  it('refuses a move to no page or to the page on screen', () => {
    const h = walk(page('home'), page('players'))
    expect(moved(h, -1)).toBeNull()
    expect(moved(h, 2)).toBeNull()
    expect(moved(h, 1)).toBeNull()
    expect(moved(EMPTY_HISTORY, 0)).toBeNull()
  })

  it('takes the same player at a position, or a waiting dashboard filled in, as the same page', () => {
    let h = walk(player('2544'), player('2544', 'G'))
    expect(h.entries).toHaveLength(1)
    const waiting: NavLocation = { league: 'nba', screen: 'team', team: null, player: null }
    h = shown(h, waiting, 'page')
    h = shown(h, { ...waiting, team: 'DET' }, 'page')
    expect(h.entries.map((e) => e.team)).toEqual([null, 'DET'])
  })

  it('does not take a dashboard getting its default in the other league as the same page', () => {
    const waiting: NavLocation = { league: 'nba', screen: 'team', team: null, player: null }
    const h = walk(waiting, { ...waiting, league: 'wnba', team: '14' })
    expect(h.entries.map((e) => [e.league, e.team])).toEqual([
      ['nba', null],
      ['wnba', '14']
    ])
  })

  it('goes back to Games with no game chosen and leaves the pages ahead in place', () => {
    // Games from the nav (its default game), a game chosen in the rail, a player from the box score.
    const games = (game: string | null): NavLocation => ({ ...page('games'), game })
    let h = walk(games(null), games('G1'), player('1'))
    h = moved(h, 1)!
    h = shown(h, games('G1'), 'page')
    h = moved(h, 0)!
    // The shell shows Games with no game again and says so outright.
    h = shown(h, games(null), 'page')
    expect(h.index).toBe(0)
    expect(h.entries.map((e) => e.player?.id ?? e.game)).toEqual([null, 'G1', '1'])
    expect(canForward(h)).toBe(true)
  })

  it('puts a page in the place of the one on screen, keeping how that one was reached', () => {
    let h = shown(EMPTY_HISTORY, page('home'), 'nav')
    h = shown(h, player('1'), 'nav')
    h = replaced(h, page('standings'))
    expect(screens(h)).toEqual(['home', 'standings'])
    expect(h.entries[1].via).toBe('nav')
    expect(replaced(EMPTY_HISTORY, page('home')).entries).toHaveLength(1)
  })

  it('takes the same screen in the other league as another page, with its own league', () => {
    const h = walk(player('2544'), { ...page('home'), league: 'wnba', screen: 'player' })
    expect(h.entries.map((e) => e.league)).toEqual(['nba', 'wnba'])
  })

  it('keeps the page as it was last seen: scope, tab and title, not a season asked once', () => {
    let h = walk({ ...player('1'), scope: scope(2027), season: 2016 })
    h = shown(
      h,
      { ...player('1'), scope: scope(2016), playerTab: 'log', title: 'Kobe Bryant' },
      'page'
    )
    expect(h.entries).toHaveLength(1)
    expect(h.entries[0]).toMatchObject({
      scope: scope(2016),
      playerTab: 'log',
      title: 'Kobe Bryant'
    })
    expect(h.entries[0].season).toBeUndefined()
    // A report that does not know the title keeps the one it had.
    h = shown(h, { ...player('1'), scope: scope(2016) }, 'page')
    expect(h.entries[0].title).toBe('Kobe Bryant')
  })

  it('keeps where the page on screen was scrolled, and opens a new page with none', () => {
    let h = walk(page('players'))
    h = scrolled(h, { main: 480 })
    h = scrolled(h, { board: 1200 })
    expect(h.entries[0].scroll).toEqual({ main: 480, board: 1200 })
    h = shown(h, { ...player('1'), scroll: { main: 9 } }, 'page')
    expect(h.entries[1].scroll).toBeUndefined()
    expect(scrolled(EMPTY_HISTORY, { main: 1 })).toBe(EMPTY_HISTORY)
  })

  it('lists the ten pages before the one on screen, the latest first', () => {
    const h = walk(...Array.from({ length: 14 }, (_, i) => player(`p${i}`)))
    const list = backList(h)
    expect(list).toHaveLength(LIST_LIMIT)
    expect(list[0]).toMatchObject({ index: 12, entry: { player: { id: 'p12' } } })
    expect(list.at(-1)?.index).toBe(3)
    expect(backList(walk(page('home')))).toEqual([])
  })

  it('says where a page opened from another was reached from, and nothing for the nav', () => {
    let h = shown(EMPTY_HISTORY, page('home'), 'nav')
    expect(cameFrom(h)).toBeNull()
    h = shown(h, page('players'), 'page')
    expect(cameFrom(h)).toMatchObject({ index: 0, entry: { screen: 'home' } })
    h = shown(h, page('standings'), 'nav')
    expect(cameFrom(h)).toBeNull()
    // Back to the board: it was still reached from the home.
    h = moved(h, 1)!
    expect(cameFrom(h)?.entry.screen).toBe('home')
  })
})

describe('the history hook', () => {
  it('walks six pages, back three, forward two, and jumps from the list', () => {
    const { result } = renderHook(() => useHistory())
    const six = [
      page('home'),
      page('players'),
      player('1'),
      player('2'),
      page('games'),
      page('standings')
    ]
    act(() => {
      for (const p of six) result.current.report(p)
    })
    const step = (by: number): void => {
      act(() => {
        const to = result.current.go(result.current.history.index + by)
        if (to) result.current.report(to)
      })
    }
    step(-1)
    step(-1)
    step(-1)
    expect(result.current.history.entries[result.current.history.index].player?.id).toBe('1')
    expect(result.current.canGoForward).toBe(true)
    step(1)
    step(1)
    expect(result.current.history.entries[result.current.history.index].screen).toBe('games')
    act(() => {
      result.current.report(result.current.go(0)!)
    })
    expect(result.current.history.index).toBe(0)
    expect(result.current.history.entries).toHaveLength(6)
    expect(result.current.canGoBack).toBe(false)
  })

  it('marks the next new page as reached from the nav when told, and only that one', () => {
    const { result } = renderHook(() => useHistory())
    act(() => result.current.report(page('home')))
    act(() => result.current.via('nav'))
    // The page on screen reported again is no new page: the word waits for the next.
    act(() => result.current.report({ ...page('home'), title: 'Leaderboards' }))
    act(() => result.current.report(page('standings')))
    act(() => result.current.report(player('1')))
    expect(result.current.history.entries.map((e) => e.via)).toEqual(['page', 'nav', 'page'])
  })

  it('goes back twice for two presses before a render', () => {
    const { result } = renderHook(() => useHistory())
    act(() => {
      for (const p of [page('home'), page('players'), player('1')]) result.current.report(p)
    })
    act(() => {
      result.current.step(-1)
      result.current.step(-1)
    })
    expect(result.current.history.index).toBe(0)
    act(() => {
      expect(result.current.step(-1)).toBeNull()
    })
  })

  it('takes a page in place of the one on screen when told to', () => {
    const { result } = renderHook(() => useHistory())
    act(() => result.current.report(page('home')))
    act(() => result.current.report(player('1')))
    act(() => result.current.report(page('standings'), true))
    expect(screens(result.current.history)).toEqual(['home', 'standings'])
  })

  it('keeps a scroll without a render', () => {
    const { result } = renderHook(() => useHistory())
    act(() => result.current.report(page('players')))
    const before = result.current.history
    act(() => result.current.scroll({ main: 300 }))
    expect(result.current.history).toBe(before)
    act(() => result.current.report(player('1')))
    let to: NavLocation | null = null
    act(() => {
      to = result.current.go(0)
    })
    expect(to).toMatchObject({ screen: 'players', scroll: { main: 300 } })
  })
})

describe('the history gestures', () => {
  const key = (
    k: string,
    mods: Partial<KeyboardEventInit> = {},
    target?: HTMLElement
  ): KeyboardEvent => {
    const e = new KeyboardEvent('keydown', { key: k, altKey: true, ...mods })
    if (target) Object.defineProperty(e, 'target', { value: target })
    return e
  }

  it('reads Alt+← and Alt+→ and the mouse’s back and forward buttons', () => {
    expect(historyGesture(key('ArrowLeft'))).toBe('back')
    expect(historyGesture(key('ArrowRight'))).toBe('forward')
    expect(historyGesture(new MouseEvent('mouseup', { button: 3 }))).toBe('back')
    expect(historyGesture(new MouseEvent('mouseup', { button: 4 }))).toBe('forward')
    expect(historyGesture(new MouseEvent('mouseup', { button: 0 }))).toBeNull()
  })

  it('leaves the arrows alone without Alt, with another modifier, or while typing', () => {
    expect(historyGesture(key('ArrowLeft', { altKey: false }))).toBeNull()
    expect(historyGesture(key('ArrowLeft', { ctrlKey: true }))).toBeNull()
    expect(historyGesture(key('ArrowRight', {}, document.createElement('input')))).toBeNull()
    expect(historyGesture(key('ArrowLeft', {}, document.createElement('select')))).toBeNull()
    expect(historyGesture(key('ArrowUp'))).toBeNull()
  })
})

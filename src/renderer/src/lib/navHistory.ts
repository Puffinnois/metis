import { useCallback, useRef, useState } from 'react'
import type { ExploreTab } from '@/lib/stats/explore'
import type { PlayerTab } from '@/lib/stats/player'
import type { StatsScope } from '@/lib/stats/scope'
import type { StatsScreen } from '@/lib/stats/screens'
import type { TeamTab } from '@/lib/stats/team'
import type { LeagueId } from '@shared/leagues'
import type { LeaderboardBoard } from '@shared/stats/types'
import { navPushed } from '@/lib/navCause'
import { placeWords } from '@/lib/pageLabel'

/**
 * A page of the history (D59, T1914): a league, a screen and, on a dashboard or a game, its subject;
 * with it, the page as it was last seen, so Back and Forward show it as it was left: its scope, its
 * tab, its board and sort, and where it was scrolled to. A page carries its league, so going back to a
 * page of the other league switches back to it, and never shows one league's player, team or game
 * under the other's name.
 */
export interface NavLocation {
  league: LeagueId
  screen: StatsScreen
  team: string | null
  player: { id: string; position: string | null } | null
  /** The game open on Games. */
  game?: string | null
  /**
   * The season to show it in, where it is opened from another page: a strip row of the other league
   * opens that player in the row's season. The history never keeps it; it restores `scope` instead.
   */
  season?: number
  /** The scope the page was shown in. A change of scope alone is no new page. */
  scope?: StatsScope
  /** The dashboards' and Explore's tab. A change of tab alone is no new page either. */
  playerTab?: PlayerTab
  teamTab?: TeamTab
  exploreTab?: ExploreTab
  /** The leaderboard's board, its sort and filters, on the Players and Teams boards. */
  board?: LeaderboardBoard
  /** The saved view that board stood for (T1915), so Back returns to it, with its "Edited". */
  view?: string | null
  /** Where it was scrolled to: the page itself (`main`) and any panel that keeps its own. */
  scroll?: Record<string, number>
  /** What it shows, in words ("Points leaders", "Shai Gilgeous-Alexander"), for the trail and the list. */
  title?: string
}

/** How a page was reached: from the nav (a screen's name, the league menu) or from another page. */
export type Via = 'nav' | 'page'

export interface NavEntry extends NavLocation {
  via: Via
}

/** The pages of this window's session, oldest first, and the one on screen. */
export interface NavHistory {
  entries: NavEntry[]
  /** The page on screen; -1 before the first. */
  index: number
}

/** Pages kept; the oldest go first. */
export const HISTORY_LIMIT = 50
/** Pages the list on Back offers. */
export const LIST_LIMIT = 10

export const EMPTY_HISTORY: NavHistory = { entries: [], index: -1 }

// The same player is the same page, whichever position they were opened under, in whatever scope,
// tab, board or scroll.
const keyOf = (l: NavLocation): string =>
  JSON.stringify({
    league: l.league,
    screen: l.screen,
    team: l.team,
    player: l.player?.id ?? null,
    game: l.game ?? null
  })

export const samePage = (a: NavLocation, b: NavLocation): boolean => keyOf(a) === keyOf(b)

/** A dashboard that was waiting for its default, now showing it: the same page. */
function fillsIn(was: NavLocation, now: NavLocation): boolean {
  if (was.screen !== now.screen || was.league !== now.league) return false
  return (
    (was.screen === 'team' && was.team === null) || (was.screen === 'player' && was.player === null)
  )
}

/** What a report says of the page, keeping what it does not say (an absent title or board). */
function merged(was: NavEntry, now: NavLocation): NavEntry {
  const out: NavEntry = { ...was, via: was.via }
  for (const [k, v] of Object.entries(now)) {
    if (v !== undefined) (out as unknown as Record<string, unknown>)[k] = v
  }
  // The history restores the scope; a season asked for once is not asked again.
  delete out.season
  return out
}

/**
 * A page is on screen. The same page (or a dashboard filling in its default) updates the entry with
 * what it shows now; another page goes after the one on screen, dropping any pages ahead of it, as a
 * browser does, and the oldest go past the limit.
 */
export function isNewPage(h: NavHistory, location: NavLocation): boolean {
  const current = h.entries[h.index]
  return !current || !(samePage(current, location) || fillsIn(current, location))
}

export function shown(h: NavHistory, location: NavLocation, via: Via): NavHistory {
  const current = h.entries[h.index]
  if (current && !isNewPage(h, location)) {
    const entries = h.entries.slice()
    entries[h.index] = merged(current, location)
    return { entries, index: h.index }
  }
  const entry: NavEntry = { ...location, via }
  delete entry.season
  delete entry.scroll
  const entries = [...h.entries.slice(0, h.index + 1), entry].slice(-HISTORY_LIMIT)
  return { entries, index: entries.length - 1 }
}

/**
 * The page on screen gives way to another in its place, not after it: a league started where it was
 * left whose place could not be shown, and opened on its home instead. Back never offers the page
 * that could not be shown.
 */
export function replaced(h: NavHistory, location: NavLocation): NavHistory {
  const current = h.entries[h.index]
  if (!current) return shown(h, location, 'page')
  const entry: NavEntry = { ...location, via: current.via }
  delete entry.season
  delete entry.scroll
  const entries = h.entries.slice()
  entries[h.index] = entry
  return { entries, index: h.index }
}

/** The page on screen was scrolled; kept with it, for Back and Forward to come back to. */
export function scrolled(h: NavHistory, scroll: Record<string, number>): NavHistory {
  const current = h.entries[h.index]
  if (!current) return h
  const entries = h.entries.slice()
  entries[h.index] = { ...current, scroll: { ...current.scroll, ...scroll } }
  return { entries, index: h.index }
}

/** Moves to the page at `index` (Back, Forward, a page from the list), or null where there is none. */
export function moved(h: NavHistory, index: number): NavHistory | null {
  if (index < 0 || index >= h.entries.length || index === h.index) return null
  return { entries: h.entries, index }
}

export const canBack = (h: NavHistory): boolean => h.index > 0
export const canForward = (h: NavHistory): boolean => h.index < h.entries.length - 1

/** The pages before the one on screen, the latest first, as the list on Back offers them. */
export function backList(h: NavHistory): { index: number; entry: NavEntry }[] {
  const out: { index: number; entry: NavEntry }[] = []
  for (let i = h.index - 1; i >= 0 && out.length < LIST_LIMIT; i--) {
    out.push({ index: i, entry: h.entries[i] })
  }
  return out
}

/**
 * Where the page on screen was reached from, for the trail: the page before it, when it was opened
 * from that page. A screen opened from the nav has none.
 */
export function cameFrom(h: NavHistory): { index: number; entry: NavEntry } | null {
  const current = h.entries[h.index]
  if (!current || current.via !== 'page' || h.index === 0) return null
  return { index: h.index - 1, entry: h.entries[h.index - 1] }
}

export interface History {
  history: NavHistory
  canGoBack: boolean
  canGoForward: boolean
  /**
   * Called with every page shown; it was reached the way `via` last said, else from a page. With
   * `replace`, a new page takes the place of the one on screen (`replaced`).
   */
  report: (location: NavLocation, replace?: boolean) => void
  /** The next page is reached from the nav (a screen's name, the league menu), or from a page. */
  via: (how: Via) => void
  /** The page on screen was scrolled. */
  scroll: (scroll: Record<string, number>) => void
  /** Back, Forward or a page from the list: the page to open, as it was left; null where none. */
  go: (index: number) => NavEntry | null
  /**
   * Back (-1) or Forward (+1) from the page on screen as the history has it now, not as last
   * rendered: two presses within one render go back twice.
   */
  step: (by: number) => NavEntry | null
}

export function useHistory(): History {
  const [history, setHistory] = useState<NavHistory>(EMPTY_HISTORY)
  // Read and written outside React's batching, so a report right after a move sees the move.
  const live = useRef<NavHistory>(EMPTY_HISTORY)
  const pending = useRef<Via>('page')
  const put = useCallback((next: NavHistory) => {
    live.current = next
    setHistory(next)
  }, [])

  const report = useCallback(
    (location: NavLocation, replace = false) => {
      const h = live.current
      const fresh = isNewPage(h, location)
      if (fresh) navPushed(location.screen, placeWords(location), replace)
      put(replace && fresh ? replaced(h, location) : shown(h, location, pending.current))
      // Said for the next new page only; a report of the page on screen leaves it said.
      if (fresh) pending.current = 'page'
    },
    [put]
  )
  const via = useCallback((how: Via) => {
    pending.current = how
  }, [])
  // Not put through React: a scroll re-renders nothing.
  const scroll = useCallback((s: Record<string, number>) => {
    live.current = scrolled(live.current, s)
  }, [])
  const go = useCallback(
    (index: number): NavEntry | null => {
      const next = moved(live.current, index)
      if (!next) return null
      put(next)
      return next.entries[index]
    },
    [put]
  )
  const step = useCallback((by: number) => go(live.current.index + by), [go])

  return {
    history,
    canGoBack: canBack(history),
    canGoForward: canForward(history),
    report,
    via,
    scroll,
    go,
    step
  }
}

const typing = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement &&
  (t.isContentEditable ||
    t.tagName === 'INPUT' ||
    t.tagName === 'TEXTAREA' ||
    t.tagName === 'SELECT')

/**
 * Alt+← and the mouse's back button go back; Alt+→ and its forward button go forward. Not while
 * typing, where Alt+← and Alt+→ belong to the text.
 */
export function historyGesture(e: KeyboardEvent | MouseEvent): 'back' | 'forward' | null {
  if (e instanceof MouseEvent) return e.button === 3 ? 'back' : e.button === 4 ? 'forward' : null
  if (!e.altKey || e.ctrlKey || e.shiftKey || e.metaKey || typing(e.target)) return null
  return e.key === 'ArrowLeft' ? 'back' : e.key === 'ArrowRight' ? 'forward' : null
}

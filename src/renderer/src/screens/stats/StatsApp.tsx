import {
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState
} from 'react'
import { boardForMetric } from '@/lib/stats/categoryViews'
import { StatsNav, type ShellHistory } from '@/components/stats/StatsNav'
import { Trail } from '@/components/stats/Trail'
import { PeekProvider } from '@/components/stats/Peek'
import { api } from '@/lib/api'
import { TURN_ON, useLeague } from '@/lib/stats/league'
import { useNoteScreen } from '@/lib/dev/noteContext'
import { errorMessage } from '@/lib/format'
import type { NavLocation } from '@/lib/navHistory'
import { pageTitle } from '@/lib/pageLabel'
import { PageTitleContext } from '@/lib/pageTitle'
import { KEEP_AFTER_MS, placeHolds, type KeptPlace } from '@/lib/places'
import type { BoardDef } from '@/lib/stats/boards'
import type { ChartState } from '@/lib/stats/chart'
import type { CompareState } from '@/lib/stats/compare'
import { TrayBar } from '@/components/stats/Tray'
import { useKeepFirstPickInView } from '@/lib/stats/trayScroll'
import { TRAY_PX, TrayProvider, useTrayState } from '@/lib/stats/useTray'
import { pickCount, starsPlace, trayPlace, undoStar, type StarStep } from '@/lib/stats/tray'
import { lastSubject, type ExploreSubject, type ExploreTab } from '@/lib/stats/explore'
import type { GamesState } from '@/lib/stats/games'
import {
  bestFirst,
  defaultBoard,
  knownBoard,
  tabOf,
  type LeaderboardOpen
} from '@/lib/stats/leaderboard'
import { defaultPlayer, railQuery, type PlayerTab } from '@/lib/stats/player'
import {
  defaultScope,
  seasonOf,
  seasonScope,
  type StatsScope,
  emptyScreenNote
} from '@/lib/stats/scope'
import { NAV_ITEMS, type StatsScreen } from '@/lib/stats/screens'
import {
  createSessionStore,
  freshSession,
  keepSession,
  locationOf,
  onScreenKey,
  SessionContext,
  sessionOf,
  showScreen
} from '@/lib/stats/session'
import { defaultTeam, defaultTeamQuery, teamIn, type TeamTab } from '@/lib/stats/team'
import { trendsFor, type TrendsState } from '@/lib/stats/trends'
import { usePlayerInfo, useStatsData, useStatsQuery } from '@/lib/stats/useStats'
import { downloadOf, leagueHolds, useLeagueDownloads } from '@/lib/stats/downloads'
import { StatsData } from '@/screens/stats/StatsData'
import { FirstRunLeagues } from '@/components/stats/FirstRunLeagues'
import { StatsExplore } from '@/screens/stats/StatsExplore'
import { StatsGames } from '@/screens/stats/StatsGames'
import { StatsFavourites } from '@/screens/stats/StatsFavourites'
import { StatsGlossary } from '@/screens/stats/StatsGlossary'
import { StatsHome } from '@/screens/stats/StatsHome'
import { StatsLeaderboard } from '@/screens/stats/StatsLeaderboard'
import { UndoToast } from '@/components/UndoToast'
import { navReport, noteNav, screenAsked } from '@/lib/navCause'
import { useUndoHandler } from '@/lib/undo'
import { useFavourites } from '@/lib/stats/favourites'
import { resolveView, useViewLinks, viewRef, type ViewRef } from '@/lib/stats/viewLinks'
import { undoViewStep, viewsPlace, type ViewStep } from '@/lib/stats/viewSteps'
import { StatsPlayer } from '@/screens/stats/StatsPlayer'
import { StatsStandings } from '@/screens/stats/StatsStandings'
import { StatsTeam } from '@/screens/stats/StatsTeam'
import type { BoardMode, LeaderboardBoard, StatsView } from '@shared/stats/types'
import type { LeagueId } from '@shared/leagues'
import type { UpdateState } from '@shared/types'
import { useAnyRefreshBusy, useReadAhead } from '@/lib/stats/readAhead'
import { showKeptSize } from '@/lib/stats/kept'
import { carryInto } from '@/lib/carry'
import { MotionVisits, PENDING } from '@/lib/motion'
import { JumpBox, type JumpHandle } from '@/components/stats/JumpBox'
import { DoorProvider, type DoorActions } from '@/lib/stats/doorway'
import { boardFor } from '@/lib/stats/answer'
import { chartAxes, resetChart } from '@/lib/stats/chart'

/**
 * A page to open: Back, Forward, a page from Back's list, or a dev note's "Go there"; a new nonce opens
 * it again. Its league is the one on screen by the time it opens: a page of the other league switches
 * to it first. A page from the history comes with how it was left (its scope, tabs, board, scroll).
 */
export interface StatsFocus {
  location: NavLocation
  nonce: number
}

/**
 * The shell on screen, for App to open a page of its league in the event that asks (T1910): set and
 * cleared by the shell in a layout effect, so it is the mounted shell's or nothing.
 */
export interface FocusApplier {
  league: LeagueId
  arrive: (focus: StatsFocus) => void
}

interface StatsAppProps {
  update: UpdateState
  version: string | null
  onOpenUpdate: () => void
  onToggleTheme: () => void
  focus?: StatsFocus | null
  /** The shell on screen registers its `arrive` with App's open, and unregisters it as it goes. */
  onApplier?: (applier: FocusApplier) => () => void
  /** Every page shown, for the history; `replace` when it takes the place of the one before. */
  onLocation?: (location: NavLocation, replace?: boolean) => void
  /** Back, Forward, Back's list and the trail (T1914). */
  history?: ShellHistory
  /** A screen opened from the nav: the next page is reached from the nav, so it has no trail. */
  onNavVia?: () => void
  /** The page on screen was scrolled, for Back and Forward to come back to. */
  onScrolled?: (scroll: Record<string, number>) => void
  /** The focus is open: the shell is built again for each league and must not open it twice. */
  onFocused?: () => void
  /** A page of any league, switching to it first: a career strip's row of the other league. */
  onOpenPage?: (location: NavLocation) => void
}

// Keys that are held, not pressed: one alone (a held Alt repeating) is no reader's key.
const MODIFIER_KEYS = new Set(['Alt', 'AltGraph', 'Control', 'Meta', 'Shift'])

/** The app's shell: the nav, the status of the stats database, and the screen. */
export function StatsApp({
  update,
  version,
  onOpenUpdate,
  onToggleTheme,
  focus = null,
  onApplier,
  onLocation,
  history,
  onNavVia,
  onScrolled,
  onFocused,
  onOpenPage
}: StatsAppProps): React.JSX.Element {
  // The shell is built for one league (App keys it by the league on screen), so all of this is that
  // league's, and comes back as it was left when the league does (`lib/stats/session.ts`).
  const leagueEntry = useLeague()
  const league = leagueEntry.id
  const downloads = useLeagueDownloads()
  const data = useStatsData()
  const outer = useContext(SessionContext)
  const [own] = useState(createSessionStore)
  const store = outer ?? own
  const [kept] = useState(() => sessionOf(store, league) ?? freshSession())
  // The screen is the app's: a switch keeps it. A league started where it was left opens on its own
  // kept screen the first time it is shown (D59).
  const [screen, setScreenState] = useState<StatsScreen>(
    () => store.keptScreen.get(league) ?? store.screen
  )
  // Every change of screen goes through here, so dev mode can say who asked for it (navCause.ts).
  const setScreen = useCallback((to: StatsScreen): void => {
    screenAsked(to)
    setScreenState(to)
  }, [])
  useEffect(() => {
    store.keptScreen.delete(league)
  }, [store, league])
  // The store's counts on the window for the drives that measure it, in dev mode only (kept.ts).
  useEffect(() => {
    void api.dev
      ?.mode?.()
      .then((on) => on && showKeptSize())
      .catch(() => undefined)
  }, [])
  const [focused, setFocused] = useState<number | null>(null)
  // The player dashboard: the player chosen this session, else the league's leading scorer.
  const [player, setPlayer] = useState<string | null>(kept.player)
  const [playerTab, setPlayerTab] = useState<PlayerTab>(kept.playerTab)
  // The team dashboard: the team chosen this session, else the best record in scope.
  const [team, setTeam] = useState<string | null>(kept.team)
  const [teamTab, setTeamTab] = useState<TeamTab>(kept.teamTab)
  // Games: the day and game chosen, kept for the session.
  const [games, setGames] = useState<GamesState>(kept.games)
  // Explore: its tab and each tab's state, kept for the session.
  const [exploreTab, setExploreTab] = useState<ExploreTab>(kept.exploreTab)
  const [chart, setChart] = useState<ChartState>(kept.chart)
  const [compare, setCompare] = useState<CompareState>(kept.compare)
  const [trends, setTrends] = useState<TrendsState>(kept.trends)
  const [lastShown, setLastShown] = useState<ExploreSubject | null>(kept.lastShown)
  // A season asked for with a page opened from another (a strip's row): applied once the league's
  // seasons are read, so the type it falls back to is that season's own.
  const [askedSeason, setAskedSeason] = useState<number | null>(null)
  const [askedScope, setAskedScope] = useState<StatsScope | null>(null)
  const [open, setOpen] = useState<LeaderboardOpen | null>(kept.open)
  // A league started where it was left (D59) is checked once its seasons are read, in render, so a
  // place that no longer holds is never painted. A move of the reader's ends the restore before any
  // judgement can run: a page opened while the seasons are still on their way is the reader's, and
  // the check below must never send it to the home (T1910). A move made in a transition (every
  // press acts in one, press.ts) ends it in its handler, at once, by taking the league out of the
  // store's pending restores: a state update there would wait with the transition, and the seasons'
  // render could judge the place while the move is still pending (`leaveRestore`).
  const [restoring, setRestoring] = useState(() => store.restored.has(league))
  const leaveRestore = (): void => {
    store.restored.delete(league)
    setRestoring(false)
  }
  useEffect(() => {
    if (focus && focus.nonce === focused) onFocused?.()
  }, [focus, focused, onFocused])
  const [chosen, setChosen] = useState<StatsScope | null>(kept.chosen)
  if (askedScope !== null) {
    setAskedScope(null)
    setChosen(askedScope)
  }
  // A page arrived at: one of the history (T1914), or one the box, a strip, the rail's search or a
  // favourite opened in another season. When its league is on screen, App calls this in the event
  // that asked (`focusApplier`): ordinary updates, queued after any still waiting in a transition,
  // so React keeps them in order when it rebuilds the screen from its base. Set by the render phase
  // instead, they are lost in that rebuild: a press that asked for the screen already shown leaves
  // its update waiting, unrendered, and the next render recomputes the screen without the page
  // opened since (T1910's fall back to the home). In render only for a new shell, after a league
  // switch, which has nothing pending.
  const [arrived, setArrived] = useState<StatsFocus | null>(null)
  const arrive = (location: NavLocation, nonce: number, inEvent: boolean): void => {
    // A move of the reader's: the restore judges nothing after it (in an event, `arriveInEvent` has
    // also taken the league out of the store's pending restores).
    setRestoring(false)
    setFocused(nonce)
    setArrived({ location, nonce })
    noteNav(`history focus ${location.screen}`)
    setScreen(location.screen)
    if (location.player) setPlayer(location.player.id)
    if (location.team) setTeam(location.team)
    // Games with no game chosen is a page of its own (its default game): going back to it shows that
    // again, rather than the game chosen since, which would be another page and break the history.
    // Only the game changes: the day, the favourites filter and the officials stay as they are, and a
    // game named is shown on its own day.
    if (location.screen === 'games') {
      const game = location.game ?? null
      setGames((g) =>
        game === g.game ? g : { ...g, game, ...(game === null ? {} : { date: null }) }
      )
    }
    if (location.playerTab) setPlayerTab(location.playerTab)
    // A page of the history: as it was left, its scope, tabs and board included (T1914). In an
    // event the scope is set at once; in render it waits a pass, as every render-phase change does.
    if (location.scope) {
      if (inEvent) setChosen(location.scope)
      else setAskedScope(location.scope)
    }
    // The season asked with the page (a strip's row, the box's player of another season): in an
    // event with the seasons read, set at once, after the scope, as the render pass below would;
    // otherwise once the seasons are read. Set by the render phase, it would be lost as the screen
    // was, should a transition still hold a change of the scope (T1910).
    if (location.season !== undefined) {
      const asked = inEvent ? seasonOf(data.seasons, location.season) : undefined
      if (asked) setChosen(seasonScope(asked))
      else if (!inEvent || data.seasons.length === 0) setAskedSeason(location.season)
    }
    if (location.teamTab) setTeamTab(location.teamTab)
    if (location.exploreTab) setExploreTab(location.exploreTab)
    const board = location.board
    // With the saved view it stood for (T1915), so Back returns to the view and its "Edited".
    const view = location.view ?? null
    if (board) setOpen((o) => ({ board, selected: null, nonce: (o?.nonce ?? 0) + 1, view }))
  }
  // A focus handed to a new shell (or to one not yet able to take it in the event): applied in render.
  const focusPending = focus !== null && focus.nonce !== focused && focus.location.league === league
  if (focus && focusPending) arrive(focus.location, focus.nonce, false)
  // The shell on screen takes App's pages in the event: the latest closure, read through a ref as the
  // doors' acts are, and registered once for the shell's life.
  const arriveInEvent = (f: StatsFocus): void => {
    leaveRestore()
    arrive(f.location, f.nonce, true)
  }
  const arriveNow = useRef<((f: StatsFocus) => void) | null>(null)
  useLayoutEffect(() => {
    arriveNow.current = arriveInEvent
  })
  useLayoutEffect(
    () => onApplier?.({ league, arrive: (f) => arriveNow.current?.(f) }),
    [onApplier, league]
  )
  const scope = chosen ?? defaultScope(data.seasons, data.status)
  // A page read ahead when the pointer rests on its link (T1909), never while any league's refresh is
  // busy (readAhead.ts says why).
  const refreshBusy = useAnyRefreshBusy()
  useReadAhead(
    refreshBusy || data.status?.busy || !data.version
      ? null
      : {
          league,
          version: data.version,
          scope,
          playerMode:
            (store.onScreen.get(onScreenKey('player', league, 'mode')) as BoardMode) ?? 'perGame',
          teamMode:
            (store.onScreen.get(onScreenKey('team', league, 'mode')) as BoardMode) ?? 'perGame',
          byId: data.byId
        }
  )
  if (askedSeason !== null && data.seasons.length > 0) {
    setAskedSeason(null)
    const asked = seasonOf(data.seasons, askedSeason)
    if (asked) setChosen(seasonScope(asked))
  }
  // The Data panel, opened on one league's section (a strip's "Download … for the full profile").
  const [dataLeague, setDataLeague] = useState<LeagueId | null>(null)
  const openData = (other: LeagueId): void => {
    setDataLeague(other)
    setScreen('data')
  }
  const [views, setViews] = useState<StatsView[]>([])
  const [viewsError, setViewsError] = useState<string | null>(null)

  // The league keeps all of it for when it is back on screen.
  useEffect(() => {
    keepSession(store, league, {
      chosen,
      player,
      playerTab,
      team,
      teamTab,
      games,
      exploreTab,
      chart,
      compare,
      trends,
      lastShown,
      open
    })
  })
  useEffect(() => showScreen(store, screen), [store, screen])

  // Saved views are the league's own (D35): the list is the league on screen's, and one opens there.
  useEffect(() => {
    if (!data.version) return
    void api.stats
      .views(league)
      .then(setViews)
      .catch((err) => setViewsError(errorMessage(err)))
  }, [data.version, league])

  // The query hook keys on the query's text, so a new object each render runs nothing again.
  const leaders = useStatsQuery(
    player === null && screen === 'player' && data.byId.size > 0
      ? railQuery('ALL', null, 'pts', scope, 'perGame', data.byId)
      : null,
    data.version
  )
  const shownPlayer = player ?? defaultPlayer(leaders.result)
  // Once on screen, the default is the player: a new season or range does not switch it.
  if (player === null && screen === 'player' && shownPlayer !== null) setPlayer(shownPlayer)
  // A page opened from a press: the press's frame is painted first and the page follows in the next
  // ones, rather than the whole screen drawn before anything shows (D58, T1909).
  // From another screen, a pointer press carries the row's name into the page's hero (T1908).
  const openPlayer = (id: string): void => {
    leaveRestore()
    carryInto(
      screen !== 'player',
      () => {
        setPlayer(id)
        setScreen('player')
      },
      'player'
    )
  }

  const bestTeam = useStatsQuery(
    team === null && screen === 'team' && data.byId.size > 0 ? defaultTeamQuery(scope) : null,
    data.version
  )
  const shownTeam =
    team ??
    (bestTeam.loading ? null : defaultTeam(bestTeam.result, seasonOf(data.seasons, scope.season)))
  if (team === null && screen === 'team' && shownTeam !== null) setTeam(shownTeam)
  const openTeam = (id: string): void => {
    leaveRestore()
    carryInto(
      screen !== 'team',
      () => {
        setTeam(id)
        setScreen('team')
      },
      'team'
    )
  }

  const openGame = (id: string): void => {
    // The game on show asked for again: nothing to do, and nothing left waiting in a transition.
    if (screen === 'games' && games.game === id) return
    leaveRestore()
    carryInto(screen !== 'games' || games.game === null, () => {
      setGames({ date: null, game: id })
      setScreen('games')
    })
  }

  // The page on show: the peek closes on its change (T1913), and motion reveals once per page (T1908).
  // A subject not chosen yet is pending: its default arriving continues the same visit.
  const subject = (id: string | null, on: boolean): string => id ?? (on ? PENDING : '')
  const page = `${league}|${screen}|${subject(player, screen === 'player')}|${subject(team, screen === 'team')}|${screen === 'games' ? `${games.game ?? ''}|${games.date ?? ''}` : ''}`

  // The Compare tray (T1916): Compare's own picks, made from any screen of the league.
  const tray = useTrayState({
    league,
    compare,
    setCompare,
    data,
    scope,
    // Not a press of the nav: Compare reached from a page keeps the trail back to it, as on main. On
    // Compare itself there is no change of page, so nothing is marked at all. A transition, as every
    // change of screen is (D58), so the press answers before Compare's reads.
    onOpen: () => {
      if (screen === 'explore' && exploreTab === 'compare') return
      leaveRestore()
      startTransition(() => {
        setExploreTab('compare')
        setScreen('explore')
      })
    }
  })
  const onCompareScreen = screen === 'explore' && exploreTab === 'compare'
  const trayShown = !onCompareScreen && pickCount(compare) > 0
  // The first pick brings the tray in and the list above gets shorter: the row just picked is kept in
  // view, by at most the tray's height (the manager's ruling 13).
  useKeepFirstPickInView(pickCount(compare), trayShown, tray.takeRow, TRAY_PX)
  // What floats at the foot of the window (the undo toast, the dev note button) stands above the
  // tray, never over it. Set on the document because the dev tools sit outside this screen.
  useEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--tray-h', trayShown ? `${TRAY_PX}px` : '0px')
    return () => void root.removeProperty('--tray-h')
  }, [trayShown])
  // A star set or taken off anywhere is a step of undo (D59, T1916), put back by `undoStar`.
  const favourites = useFavourites()
  useUndoHandler(starsPlace(league), (step) => undoStar(favourites, step as StarStep))
  // Explore's entry from other screens: Trends on one player or team, optionally on a metric.
  const openTrends = (subject: ExploreSubject, metric?: string): void => {
    setTrends((t) => trendsFor(t, subject, metric))
    setExploreTab('trends')
    setScreen('explore')
  }
  // Trends opens on the player or team a dashboard showed last.
  const shown = lastSubject(lastShown, screen, shownPlayer, shownTeam)
  if (shown !== lastShown) setLastShown(shown)

  const locationPlayer = screen === 'player' ? shownPlayer : null
  const locationTeam = screen === 'team' ? shownTeam : null
  const locationGame = screen === 'games' ? games.game : null

  // The leaderboard keeps its board itself, by screen; the shell hears when it changes, so the history
  // and the kept place hold the board as the leaderboard holds it, its sort and filters included, and a
  // column past its limit too (the leaderboard shows it within the limit and names what is left out).
  const [, boardChanged] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const heard = (key: string): void => {
      if (key.endsWith('|board')) boardChanged()
    }
    store.listeners.add(heard)
    return () => {
      store.listeners.delete(heard)
    }
  }, [store])
  const boardEntity = screen === 'players' ? 'player' : screen === 'teams' ? 'team' : null
  const ownBoard = boardEntity
    ? (store.onScreen.get(onScreenKey(screen, league, 'board')) as
        { nonce: number | null; board: LeaderboardBoard; view?: ViewRef | null } | null | undefined)
    : null
  const openedBoard = open && open.board.entity === boardEntity ? open : null
  // As the leaderboard picks it: its own while it is the one opened, else the one opened.
  const heldBoard = boardEntity
    ? ownBoard && ownBoard.nonce === (openedBoard?.nonce ?? null)
      ? ownBoard.board
      : (openedBoard?.board ?? null)
    : null
  const boardKey = heldBoard ? JSON.stringify(heldBoard) : null
  // The saved view that board stands for (T1915), so it comes back knowing whether it was changed.
  useViewLinks()
  const viewOnScreen = boardEntity
    ? resolveView(
        ownBoard && ownBoard.nonce === (openedBoard?.nonce ?? null)
          ? (ownBoard.view ?? null)
          : (openedBoard?.view ?? null)
      )
    : null
  // The last board seen, whichever screen is on show: the place keeps it (D59).
  const [lastBoard, setLastBoard] = useState<string | null>(
    kept.open ? JSON.stringify(kept.open.board) : null
  )
  const [lastView, setLastView] = useState<ViewRef | null>(kept.open?.view ?? null)
  if (boardKey !== null && boardKey !== lastBoard) setLastBoard(boardKey)
  if (boardKey !== null && viewOnScreen !== lastView) setLastView(viewOnScreen)

  // What each page shows, in words, for the trail and Back's list; a player's and a game's from the page.
  const [titles, setTitles] = useState<Record<string, string>>({})
  const putTitle = useCallback((subject: string, title: string | null) => {
    if (title !== null) setTitles((t) => (t[subject] === title ? t : { ...t, [subject]: title }))
  }, [])
  const title = pageTitle(
    {
      screen,
      board: heldBoard ?? undefined,
      exploreTab,
      player: locationPlayer === null ? null : { id: locationPlayer, position: null },
      team: locationTeam,
      game: locationGame
    },
    {
      byId: data.byId,
      teamName: (id) => (data.seasons.length ? teamIn(data.seasons, scope.season, id).name : null),
      titles
    }
  )

  // The page goes to the history with how it is shown: its scope, tab and board. A change of any of
  // those alone is no new page (`lib/navHistory.ts`). Reported before paint, so a page's place in
  // the history is set before anything on it can be scrolled.
  const scopeKey = JSON.stringify(scope)
  const tabOnScreen =
    screen === 'player'
      ? { playerTab }
      : screen === 'team'
        ? { teamTab }
        : screen === 'explore'
          ? { exploreTab }
          : {}
  const tabKey = JSON.stringify(tabOnScreen)
  const pageKey = JSON.stringify([league, screen, locationPlayer, locationTeam, locationGame])
  // A fallback to the home takes the restored page's place in the history (counted, so each is used once).
  const [fellBack, setFellBack] = useState(0)
  const reportedFallback = useRef(0)
  const main = useRef<HTMLElement | null>(null)
  const settling = useRef(false)
  const shownPage = useRef<string | null>(null)
  const appliedFocus = useRef<number | null>(null)
  const restoreRun = useRef<(() => void) | null>(null)
  const settleFrame = useRef(0)
  // For dev mode's cause log (navCause.ts): this shell's own id, and the restore's state and the
  // season chosen as of this commit, read by the report below without making it run again.
  const [instance] = useState(() => Math.random().toString(36).slice(2, 7))
  const reportState = useRef({ restoring, chosen: chosen?.season ?? null })
  useLayoutEffect(() => {
    reportState.current = { restoring, chosen: chosen?.season ?? null }
  })
  useLayoutEffect(() => {
    const replace = fellBack !== reportedFallback.current
    navReport(
      instance,
      screen,
      replace,
      fellBack,
      reportState.current.restoring,
      reportState.current.chosen
    )
    reportedFallback.current = fellBack
    const location: NavLocation = {
      ...locationOf(league, screen, {
        player: locationPlayer,
        team: locationTeam,
        game: locationGame
      }),
      // Said outright, so Games with no game chosen stays that page in the history.
      game: locationGame,
      scope: JSON.parse(scopeKey) as StatsScope,
      ...(JSON.parse(tabKey) as Partial<NavLocation>),
      ...(boardKey === null
        ? {}
        : { board: JSON.parse(boardKey) as LeaderboardBoard, view: viewOnScreen }),
      title
    }
    if (replace) onLocation?.(location, true)
    else onLocation?.(location)
  }, [
    league,
    screen,
    locationPlayer,
    locationTeam,
    locationGame,
    scopeKey,
    tabKey,
    boardKey,
    viewOnScreen,
    title,
    onLocation,
    fellBack,
    instance
  ])

  // Another page opens at its top, in every panel that keeps its own scroll; a page of the history
  // (Back, Forward, the list) where it was left, even when it is the same page as the one on screen.
  // The scrolls the change itself causes (a shorter page clamping) are not the reader's, so not kept.
  useLayoutEffect(() => {
    const asked = arrived !== null && arrived.nonce === focused && appliedFocus.current !== focused
    if (asked) appliedFocus.current = focused
    const wanted = asked ? (arrived.location.scroll ?? null) : null
    const first = shownPage.current === null
    const changed = shownPage.current !== pageKey
    shownPage.current = pageKey
    if (!changed && !asked) return
    // The first page shown opens at its top already: writing a scroll position would force the
    // browser to lay the page out before its first paint, for nothing (T1909).
    if (first && (!wanted || Object.keys(wanted).length === 0)) return
    const el = main.current
    if (!el) return
    // A restore still trying belongs to the page before: this page supersedes it.
    restoreRun.current?.()
    restoreRun.current = null
    // So does a page opened at its top a moment ago, still waiting to end its settling: left to run,
    // it would start keeping scrolls in the middle of this one's restore.
    cancelAnimationFrame(settleFrame.current)
    settling.current = true
    const panels = (): HTMLElement[] => [
      el,
      ...el.querySelectorAll<HTMLElement>('[data-keep-scroll]')
    ]
    if (!wanted || Object.keys(wanted).length === 0) {
      for (const panel of panels()) panel.scrollTop = 0
      settleFrame.current = requestAnimationFrame(() => {
        settleFrame.current = requestAnimationFrame(() => (settling.current = false))
      })
      return
    }
    for (const panel of panels()) {
      const name = panel === el ? 'main' : (panel.dataset.keepScroll ?? '')
      if (!(name in wanted)) panel.scrollTop = 0
    }
    // The page's rows arrive with its reads: try each frame until each panel is tall enough to be
    // scrolled there, for at most two seconds, and stop if the reader scrolls first. Meanwhile each
    // panel goes as near as it can, so a page now shorter than it was ends at its nearest point (the
    // top, when it has nothing to scroll), never at the offset of the page before. A key held down
    // alone (the Alt of Alt+Left, repeating) is no scroll of the reader's.
    const left = new Map(Object.entries(wanted))
    const until = performance.now() + 2000
    let frame = 0
    const stop = (): void => {
      cancelAnimationFrame(frame)
      settling.current = false
      el.removeEventListener('wheel', stop)
      el.removeEventListener('pointerdown', stop)
      window.removeEventListener('keydown', onKey)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (!MODIFIER_KEYS.has(e.key)) stop()
    }
    const step = (): void => {
      for (const [name, top] of [...left]) {
        const target =
          name === 'main' ? el : el.querySelector<HTMLElement>(`[data-keep-scroll="${name}"]`)
        if (!target) continue
        const room = Math.max(0, target.scrollHeight - target.clientHeight)
        target.scrollTop = Math.min(top, room)
        if (room >= top) left.delete(name)
      }
      if (left.size === 0 || performance.now() > until) return stop()
      frame = requestAnimationFrame(step)
    }
    el.addEventListener('wheel', stop, { passive: true })
    el.addEventListener('pointerdown', stop)
    window.addEventListener('keydown', onKey)
    // Kept outside the effect's cleanup: the focus clearing a moment later re-runs this effect, and
    // must not cancel the restore it started.
    restoreRun.current = stop
    step()
  }, [pageKey, arrived, focused])
  useEffect(
    () => () => {
      restoreRun.current?.()
      cancelAnimationFrame(settleFrame.current)
    },
    []
  )

  // The reader's scrolling, kept with the page: the page itself and any panel marked to keep its own.
  useEffect(() => {
    const el = main.current
    if (!el || !onScrolled) return
    const onScroll = (e: Event): void => {
      if (settling.current) return
      const t = e.target
      if (t === el) onScrolled({ main: el.scrollTop })
      else if (t instanceof HTMLElement && t.dataset.keepScroll) {
        onScrolled({ [t.dataset.keepScroll]: t.scrollTop })
      }
    }
    el.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => el.removeEventListener('scroll', onScroll, { capture: true })
  }, [onScrolled])

  // Where the league was left, kept in metis.db for the next launch (D59): written a moment after the
  // last change, never on a scroll, and never waited on; a write that fails is logged, nothing shown.
  // A change still waiting is written at once when the shell goes (a league switch) or the page does
  // (the window closing), so the last change before either is kept.
  const place: KeptPlace = {
    screen,
    scope: chosen,
    player,
    team,
    game: games.game,
    playerTab,
    teamTab,
    exploreTab,
    board: lastBoard === null ? null : (JSON.parse(lastBoard) as LeaderboardBoard),
    view: lastBoard === null ? null : lastView
  }
  const placeKey = JSON.stringify(place)
  // The place as restored, while it could not be checked (the league's data unreadable for now): kept
  // as it was in metis.db until the reader changes something, so a passing error never overwrites it.
  const [untouched, setUntouched] = useState<string | null>(null)
  const waiting = useRef<{ league: LeagueId; place: KeptPlace } | null>(null)
  const flush = useCallback((now: boolean) => {
    const w = waiting.current
    if (!w) return
    waiting.current = null
    if (now) {
      if (!api.places.keepNow(w.league, w.place))
        console.warn('places: where the league was left was not kept')
      return
    }
    void Promise.resolve()
      .then(() => api.places.keep(w.league, w.place))
      .catch((err: unknown) => console.warn('places: where the league was left was not kept', err))
  }, [])
  useEffect(() => {
    if (!restoring) store.restored.delete(league)
  }, [restoring, store, league])
  useEffect(() => {
    // A restored place is written only once it is known to hold, so a fallback is what is kept.
    if (restoring || placeKey === untouched) return
    waiting.current = { league, place: JSON.parse(placeKey) as KeptPlace }
    const timer = setTimeout(() => flush(false), KEEP_AFTER_MS)
    return () => clearTimeout(timer)
  }, [league, placeKey, restoring, untouched, flush])
  useEffect(() => {
    const onHide = (): void => flush(true)
    window.addEventListener('pagehide', onHide)
    return () => {
      window.removeEventListener('pagehide', onHide)
      flush(false)
    }
  }, [flush])

  // A league started where it was left: once its seasons are read, a place that can no longer be shown
  // (its season or season type no longer held, its team or player gone) gives way to the league's
  // home, no error. Only a settled answer is judged: while the league's data cannot be read (an
  // error, a file being replaced or built) the place stays on screen, and kept as it was, until it
  // can. What is judged is the place restored, never one the reader has moved to since (a screen
  // clicked while it loads, a page opened in another season): a move ends the restore, and the
  // reader's own place is kept from then on.
  const [restoredPlace] = useState(() =>
    restoring
      ? { screen, scope: kept.chosen, team: kept.team, player: kept.player, board: kept.open }
      : null
  )
  const restoredPlayer = usePlayerInfo(
    restoring && restoredPlace?.screen === 'player' ? restoredPlace.player : null,
    data.version
  )
  // The catalogue comes with the seasons: read, the seasons are an answer, even an empty one.
  const seasonsRead = data.version !== null && data.byId.size > 0
  if (restoring && restoredPlace) {
    // The focus's own changes are not applied yet in the render that applies it: it counts itself.
    // So does a move still in its transition, which has already taken the league out of the store.
    const moved =
      focusPending ||
      !store.restored.has(league) ||
      screen !== restoredPlace.screen ||
      team !== restoredPlace.team ||
      player !== restoredPlace.player ||
      askedSeason !== null ||
      askedScope !== null ||
      (chosen !== null && JSON.stringify(chosen) !== JSON.stringify(restoredPlace.scope))
    if (moved) {
      setRestoring(false)
    } else if (seasonsRead && data.seasons.length === 0) {
      // A file built with no season in it: nothing to show the place in. The home, and the place
      // left in metis.db as it was for a later launch with seasons.
      setRestoring(false)
      setChosen(null)
      noteNav('restore: no season')
      setScreen('home')
      setFellBack((n) => n + 1)
      setUntouched(JSON.stringify({ ...place, screen: 'home', scope: null }))
    } else if (seasonsRead && !restoredPlayer.loading) {
      setRestoring(false)
      const gone =
        restoredPlace.screen === 'player' &&
        restoredPlace.player !== null &&
        restoredPlayer.error === null &&
        restoredPlayer.value === null
      if (!placeHolds(restoredPlace, data.seasons, gone)) {
        setChosen(null)
        noteNav('restore: the place does not hold')
        setScreen('home')
        setFellBack((n) => n + 1)
      }
    }
  }
  // A board kept by another build is read as this one reads a saved view's, once the catalogue is
  // read, whether the restore was judged or the reader moved first.
  const [boardRead, setBoardRead] = useState(() => restoredPlace?.board == null)
  if (!boardRead && data.byId.size > 0) {
    setBoardRead(true)
    setOpen((o) => (o ? { ...o, board: knownBoard(o.board, data.byId) } : o))
  }

  useNoteScreen(screen)

  // The entry a statistic's doorway came for, marked and scrolled to on the Glossary. The mark belongs
  // to the arrival: held here, never in the screen's kept state, so it goes with a change of the
  // search or a filter, an opening of the Glossary from the nav, or a relaunch.
  const [glossaryArrival, setGlossaryArrival] = useState('')
  // An arrival scrolls to its entry once; Back to the Glossary keeps the reader's scroll.
  const [arrivalFresh, setArrivalFresh] = useState(false)
  // The Glossary opened on a search: its own filters, written where it reads them as it opens.
  const openGlossary = (
    search: string,
    entity?: 'player' | 'team',
    category = '',
    arrived = ''
  ): void => {
    const put = (name: string, value: unknown): void =>
      void store.onScreen.set(onScreenKey('glossary', league, name), value)
    put('search', search)
    put('category', category)
    put('family', '')
    put('level', '')
    setGlossaryArrival(arrived)
    setArrivalFresh(arrived !== '')
    if (entity) put('entity', entity)
    // On the Glossary already, the arrival is all that changes: a change of screen to the one shown
    // would wait in its transition, unrendered, and could undo a page opened after it (T1910).
    if (screen === 'glossary') return
    leaveRestore()
    startTransition(() => setScreen('glossary'))
  }
  // A statistic's board, sorted by it, in the scope on show (the season and type are the shell's), in
  // the mode the statistic was shown in where there is one; per game where it is a count.
  const openMetricBoard = (metric: string, mode: BoardMode = 'perGame'): void => {
    const info = data.byId.get(metric)
    if (!info) return
    if (info.unavailable) return openGlossary(info.label, info.entity, '', metric)
    openBoard(boardFor(info.entity, metric, mode, data.catalogue, data.byId), null)
  }
  // The jump box, opened with a question by the league home's chips (T1910).
  const jump = useRef<JumpHandle>(null)
  // The doors' acts read the last render's state through a ref, so the actions handed down are one
  // object for the shell's life: a new one each render would re-render every statistic's name under it.
  const doorActs = useRef<DoorActions | null>(null)
  const acts: DoorActions = {
    onBoard: openMetricBoard,
    onChart: (metric) => {
      const info = data.byId.get(metric)
      if (!info) return
      setChart((c) => {
        const base = c.entity === info.entity ? c : resetChart(c, { entity: info.entity })
        const axes = chartAxes(base)
        return { ...base, x: metric, y: axes.y === metric ? axes.x : axes.y }
      })
      setExploreTab('chart')
      setScreen('explore')
    },
    onTrend: (subject, metric) => openTrends({ entity: subject.entity, id: subject.id }, metric),
    onGlossary: (metric) => {
      const info = data.byId.get(metric)
      // Its own category too, so its sub-group comes first among the names that hold the words.
      if (info)
        openGlossary(info.label, info.entity, info.categories?.[0]?.split('.')[0] ?? '', metric)
    }
  }
  useLayoutEffect(() => {
    doorActs.current = acts
  })
  const doors = useMemo<DoorActions>(
    () => ({
      onBoard: (metric, mode) => doorActs.current?.onBoard(metric, mode),
      onChart: (metric) => doorActs.current?.onChart(metric),
      onTrend: (subject, metric) => doorActs.current?.onTrend(subject, metric),
      onGlossary: (metric) => doorActs.current?.onGlossary(metric)
    }),
    []
  )

  const openBoard = (board: LeaderboardBoard, selected: string | null): void => {
    leaveRestore()
    startTransition(() => {
      setOpen((o) => ({ board, selected, nonce: (o?.nonce ?? 0) + 1 }))
      setScreen(board.entity === 'player' ? 'players' : 'teams')
    })
  }
  const openFromHome = (b: BoardDef, rowId: string | null, perGame: boolean): void => {
    if (rowId !== null) {
      if (b.entity === 'player') openPlayer(rowId)
      else openTeam(rowId)
      return
    }
    // The board opens on the metric's primary category (D52), on the view that holds it.
    const at = boardForMetric(data.catalogue, tabOf(b.entity, b.tab), b.metric)
    const base = defaultBoard(b.entity, at?.tab ?? b.tab, data.byId)
    const columns = at
      ? at.view.metrics
      : base.columns.includes(b.metric)
        ? base.columns
        : [b.metric, ...base.columns]
    openBoard(
      {
        ...base,
        ...(at ? { category: at.category, view: at.view.key } : {}),
        columns,
        mode: perGame ? 'perGame' : 'raw',
        sort: { by: b.metric, dir: bestFirst(data.byId.get(b.metric)) }
      },
      rowId
    )
  }
  const openView = (v: StatsView): void => {
    setOpen((o) => ({
      board: knownBoard(v.board, data.byId),
      selected: null,
      nonce: (o?.nonce ?? 0) + 1,
      view: viewRef(v)
    }))
    setScreen(v.board.entity === 'player' ? 'players' : 'teams')
  }
  const saveView = async (name: string, board: LeaderboardBoard): Promise<StatsView> => {
    const saved = await api.stats.saveView(league, name, board)
    setViews((vs) =>
      [...vs.filter((v) => v.id !== saved.id), saved].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
      )
    )
    return saved
  }
  const deleteView = async (view: StatsView): Promise<void> => {
    await api.stats.deleteView(league, view.id)
    setViews((vs) => vs.filter((v) => v.id !== view.id))
  }
  // A saved view's undo is the league's, whichever screen is on show (T1915): the toast's Undo works
  // after the board is left, and refuses to undo over a view saved since.
  useUndoHandler(viewsPlace(league), (step) =>
    undoViewStep(step as ViewStep, {
      views: () => api.stats.views(league),
      save: saveView,
      remove: deleteView
    })
  )

  // A league with no data, or with its files loaded and no tables built from them, is not a fault:
  // every screen says why (its status carries the reason). One that is off links to the Data panel,
  // where it is turned on.
  const noData = data.status?.noData ?? null
  const holds = downloads && leagueHolds(leagueEntry, downloadOf(downloads, league))
  const unavailable = data.status !== null && !data.status.available && noData === null
  const error = data.error ?? viewsError
  // The tables and their catalogue are read once they are built, so a screen waits for all of it.
  const ready = data.version !== null && data.catalogue.length > 0 && data.seasons.length > 0
  const label =
    screen === 'data' ? 'Data' : (NAV_ITEMS.find((i) => i.id === screen)?.label ?? 'Leaderboards')
  const empty = (
    <div className="py-20 text-center">
      <h1 className="text-[15px] font-semibold">{label}</h1>
      <p className="mt-2 text-[13px] text-fg-3">{emptyScreenNote(data.status, leagueEntry)}</p>
      {noData !== null && holds === 'off' && (
        <button
          type="button"
          onClick={() => setScreen('data')}
          className="mt-3 cursor-pointer text-[13px] font-medium text-cobalt hover:underline"
        >
          {TURN_ON.label}
        </button>
      )}
    </div>
  )
  const playerBoard = screen === 'players'
  const teamBoard = screen === 'teams'
  return (
    <SessionContext.Provider value={store}>
      <PageTitleContext.Provider value={putTitle}>
        <div className="flex h-full flex-col bg-paper text-fg">
          <FirstRunLeagues />
          {/* Ctrl+Z and its toast (D59): the steps of the page on show. */}
          <UndoToast
            places={[
              `${screen}|${league}`,
              ...(boardEntity ? [viewsPlace(league)] : []),
              // The league's picks and stars, which last across its screens (T1916).
              trayPlace(league),
              starsPlace(league)
            ]}
          />
          <StatsNav
            current={screen}
            onNavigate={(to) => {
              // The screen already on show is no new page, so says nothing of how the next is reached.
              if (to !== screen) onNavVia?.()
              if (to === 'glossary') setGlossaryArrival('')
              noteNav(`nav ${to}`)
              // The screen shown, pressed again, does nothing (as it did on screen): a change to the
              // screen shown would wait in its transition, never rendered, until a later render
              // rebuilt the screen from it and dropped a page opened since (T1910).
              if (to === screen) return
              leaveRestore()
              startTransition(() => setScreen(to))
            }}
            history={history}
            status={data.status}
            update={update}
            version={version}
            onOpenUpdate={onOpenUpdate}
            onToggleTheme={onToggleTheme}
            onOpenPage={onOpenPage}
          />
          {/* The peek on a name (T1913, D59): one card for the screen on show, read in its scope. Each
              change of page is a visit, which reveals its motion once (T1908). */}
          <MotionVisits page={page}>
            <PeekProvider
              actions={{
                data,
                scope,
                page,
                onOpenPlayer: openPlayer,
                onOpenTeam: openTeam,
                compare,
                toggleCompare: tray.toggle,
                openCompare: tray.open
              }}
            >
              <TrayProvider value={tray}>
                <DoorProvider value={doors}>
                  <main ref={main} className="flex min-h-0 flex-1 flex-col overflow-auto">
                    {!restoring && history?.from && <Trail from={history.from} />}
                    {unavailable || error ? (
                      <div className="py-20 text-center text-[13px] text-bad">
                        {error ?? 'The stats database could not be opened on this computer.'}
                      </div>
                    ) : screen === 'data' ? (
                      // Every league's data, where a league is turned on: it opens whatever the league holds.
                      <StatsData focus={dataLeague} onFocused={() => setDataLeague(null)} />
                    ) : noData !== null ? (
                      empty
                    ) : !ready ? (
                      empty
                    ) : screen === 'home' ? (
                      <StatsHome
                        data={data}
                        scope={scope}
                        onScope={setChosen}
                        views={views}
                        onOpenBoard={openFromHome}
                        onOpenView={openView}
                        onOpenPage={onOpenPage}
                        onAsk={(text) => jump.current?.ask(text)}
                      />
                    ) : screen === 'player' ? (
                      shownPlayer !== null ? (
                        <StatsPlayer
                          data={data}
                          scope={scope}
                          onScope={setChosen}
                          player={shownPlayer}
                          onPlayer={setPlayer}
                          tab={playerTab}
                          onTab={setPlayerTab}
                          onOpenTeam={openTeam}
                          onOpenGame={openGame}
                          onOpenLeaderboard={() => setScreen('players')}
                          onTrend={(metric) =>
                            openTrends({ entity: 'player', id: shownPlayer }, metric)
                          }
                          onOpenData={openData}
                          onOpenPage={onOpenPage}
                        />
                      ) : (
                        <div className="py-20 text-center text-[13px] text-fg-3">
                          {leaders.error ??
                            (leaders.loading ? 'Loading…' : 'Nobody played in this range.')}
                        </div>
                      )
                    ) : screen === 'team' ? (
                      shownTeam !== null ? (
                        <StatsTeam
                          data={data}
                          scope={scope}
                          onScope={setChosen}
                          team={shownTeam}
                          onTeam={setTeam}
                          tab={teamTab}
                          onTab={setTeamTab}
                          onOpenLeaderboard={() => setScreen('teams')}
                          onOpenPlayer={openPlayer}
                          onOpenGame={openGame}
                          onTrend={(metric) =>
                            openTrends({ entity: 'team', id: shownTeam }, metric)
                          }
                        />
                      ) : (
                        <div className="py-20 text-center text-[13px] text-fg-3">
                          {bestTeam.error ?? 'Loading…'}
                        </div>
                      )
                    ) : screen === 'games' ? (
                      <StatsGames
                        data={data}
                        scope={scope}
                        onScope={setChosen}
                        state={games}
                        onState={setGames}
                        onOpenTeam={openTeam}
                        onOpenPlayer={openPlayer}
                      />
                    ) : screen === 'favourites' ? (
                      <StatsFavourites
                        league={league}
                        through={data.status?.through?.date ?? null}
                        onOpenPage={onOpenPage}
                        onOpenData={openData}
                      />
                    ) : screen === 'standings' ? (
                      <StatsStandings
                        data={data}
                        scope={scope}
                        onScope={setChosen}
                        onOpenTeam={openTeam}
                      />
                    ) : playerBoard || teamBoard ? (
                      <StatsLeaderboard
                        key={playerBoard ? 'player' : 'team'}
                        entity={playerBoard ? 'player' : 'team'}
                        data={data}
                        scope={scope}
                        onScope={setChosen}
                        open={open}
                        views={views}
                        onSaveView={saveView}
                        onDeleteView={deleteView}
                        onOpenView={openView}
                        onOpenRow={playerBoard ? openPlayer : openTeam}
                      />
                    ) : screen === 'explore' ? (
                      <StatsExplore
                        data={data}
                        scope={scope}
                        onScope={setChosen}
                        tab={exploreTab}
                        onTab={setExploreTab}
                        chart={chart}
                        onChart={setChart}
                        compare={compare}
                        onCompare={setCompare}
                        trends={trends}
                        onTrends={setTrends}
                        trendsFallback={lastShown}
                        onOpenPlayer={openPlayer}
                        onOpenTeam={openTeam}
                      />
                    ) : screen === 'glossary' ? (
                      <StatsGlossary
                        catalogue={data.catalogue}
                        arrived={glossaryArrival}
                        fresh={arrivalFresh}
                        onArrive={(id) => {
                          setGlossaryArrival(id)
                          setArrivalFresh(id !== '')
                        }}
                        onScrolled={() => setArrivalFresh(false)}
                      />
                    ) : (
                      empty
                    )}
                  </main>
                  <JumpBox
                    ref={jump}
                    data={data}
                    recent={history?.list ?? []}
                    onGo={(i) => history?.onGo(i)}
                    onOpenPlayer={(id, season) => {
                      if (season === scope.season || !onOpenPage) return openPlayer(id)
                      onOpenPage({
                        league,
                        screen: 'player',
                        team: null,
                        player: { id, position: null },
                        season
                      })
                    }}
                    onOpenTeam={openTeam}
                    onOpenScreen={(to, tab) => {
                      if (tab) setExploreTab(tab)
                      if (to !== screen) onNavVia?.()
                      // The Glossary by its name in the box is the nav's Glossary: no arrival.
                      if (to === 'glossary') setGlossaryArrival('')
                      if (to === screen) return
                      leaveRestore()
                      startTransition(() => setScreen(to))
                    }}
                    onOpenMetric={openMetricBoard}
                    onOpenAnswer={(board) => {
                      // The answer was read in the league's default scope: the board opens in it, so
                      // its first five are the five shown. Back returns to the scope before. The
                      // scope changes in the board's own transition: alone, it would render first on
                      // the page left, and the history would keep that page in the new scope.
                      leaveRestore()
                      startTransition(() => {
                        setChosen(null)
                        openBoard(board, null)
                      })
                    }}
                    onSearchGlossary={(text) => openGlossary(text)}
                  />
                  <TrayBar
                    tray={tray}
                    data={data}
                    shown={!onCompareScreen}
                    onOpenPlayer={openPlayer}
                    onOpenTeam={openTeam}
                  />
                </DoorProvider>
              </TrayProvider>
            </PeekProvider>
          </MotionVisits>
        </div>
      </PageTitleContext.Provider>
    </SessionContext.Provider>
  )
}

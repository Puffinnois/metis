import { OVERLAYS } from '@/lib/overlays'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { DevTools } from '@/components/dev/DevTools'
import { PicturesProvider } from '@/components/pictures/PicturesProvider'
import { UpdateDialog } from '@/components/UpdateDialog'
import { api } from '@/lib/api'
import { backList, cameFrom, historyGesture, useHistory, type NavLocation } from '@/lib/navHistory'
import { placeWords, seasonTag } from '@/lib/pageLabel'
import { storeAtLaunch } from '@/lib/places'
import { currentLeague, setLeague, useLeague } from '@/lib/stats/league'
import { NAV_ITEMS, type StatsScreen } from '@/lib/stats/screens'
import { SessionContext } from '@/lib/stats/session'
import { toggledTheme, useAppearance } from '@/lib/appearance'
import { useUpdateState } from '@/lib/useUpdateState'
import { FavouritesProvider } from '@/screens/stats/FavouritesProvider'
import { StatsApp, type FocusApplier, type StatsFocus } from '@/screens/stats/StatsApp'
import type { ShellHistory } from '@/components/stats/StatsNav'
import { leagueOf } from '@shared/leagues'
import { noteReturn } from '@/lib/motion'
import { noteNav, setNavLog } from '@/lib/navCause'
import type { NoteContext } from '@shared/devNotes'

const SCREENS = new Set<string>([...NAV_ITEMS.map((i) => i.id), 'players', 'teams'])

export default function App(): React.JSX.Element {
  const update = useUpdateState()
  const [version, setVersion] = useState<string | null>(null)
  const [updateOpen, setUpdateOpen] = useState(false)
  // The nav's theme toggle stays one click (D58): the next of Light, Grey and Dark, chosen outright.
  const appearance = useAppearance()
  const { set: setAppearance, stored: appearanceStored, system } = appearance
  const toggleTheme = useCallback(
    () => setAppearance({ theme: toggledTheme(appearanceStored, system) }),
    [setAppearance, appearanceStored, system]
  )
  // The shell is built for the league on screen, and again for each league switched to (D35).
  const league = useLeague()
  // The main process keeps the league on screen's stats worker open and closes the others once idle
  // (D22's addition of 2026-11-22).
  useEffect(() => {
    void api.leagues.onScreen(league.id).catch(() => undefined)
  }, [league.id])
  // Each league's session, kept here above the shell for when the league is back on screen; at launch,
  // each league starts where it was left (D59, T1914), read before the first render.
  const [sessions] = useState(() => storeAtLaunch(api.places.initial(), currentLeague().id))
  const [focus, setFocus] = useState<StatsFocus | null>(null)
  // Dev mode logs why each page changed (navCause.ts).
  useEffect(() => {
    void api.dev
      ?.mode?.()
      .then(setNavLog)
      .catch(() => undefined)
    return api.dev?.onModeChanged?.(setNavLog)
  }, [])
  const nonce = useRef(0)
  // The shell on screen, which opens a page of its own league in the event that asks (T1910): its
  // updates are then queued in order with any a transition still holds, where a focus handed down
  // as a prop is applied by the render phase and can be lost when React rebuilds the screen. With
  // no shell for the page's league yet (a switch, the shell not mounted), the prop, as before: a new
  // shell has nothing pending. Two pages asked in one task are applied in the order asked.
  const shellOnScreen = useRef<FocusApplier | null>(null)
  const registerShell = useCallback((applier: FocusApplier) => {
    shellOnScreen.current = applier
    return () => {
      if (shellOnScreen.current === applier) shellOnScreen.current = null
    }
  }, [])
  const open = useCallback((location: NavLocation) => {
    nonce.current += 1
    const focus = { location, nonce: nonce.current }
    const on = shellOnScreen.current
    if (on && on.league === location.league) on.arrive(focus)
    else setFocus(focus)
  }, [])
  const focused = useCallback(() => setFocus(null), [])

  // A dev note's "Go there": the screen the note was written on.
  const goTo = useCallback(
    (context: NoteContext) => {
      if (SCREENS.has(context.screen)) {
        open({
          league: currentLeague().id,
          screen: context.screen as StatsScreen,
          team: null,
          player: null
        })
      }
    },
    [open]
  )

  const history = useHistory()
  const { go, step, via, report, scroll } = history
  // A switch made by a page or the history is a move; one made from the league menu is the nav's,
  // so its page has no trail. Noted as the league changes, before the new shell reports its page.
  const [seen, setSeen] = useState({ league: league.id, moving: false })
  if (seen.league !== league.id) {
    if (!seen.moving) via('nav')
    setSeen({ league: league.id, moving: false })
  }

  // A page of any league: the league switches first, so its player, team or game is that league's
  // (D35). The history uses it, and so does a career strip's row of the other league (T1304.3).
  // A move to another league is one synchronous render, also when it is asked from inside a
  // transition (a press, Back from a pointer; T1909): the league is an external store, which React
  // never renders as a transition, so the new shell would otherwise mount before the move and the
  // page are known, and record its kept screen as a page of its own.
  const openPage = useCallback(
    (to: NavLocation) => {
      if (to.league === currentLeague().id) {
        open(to)
        return
      }
      flushSync(() => {
        setSeen((was) => ({ ...was, moving: true }))
        setLeague(to.league)
        open(to)
      })
    },
    [open]
  )
  // Back, Forward and a page from Back's list: the page as it was left. A return is a plain change of
  // page, which reveals no motion again (T1908).
  const returnTo = useCallback(
    (to: NavLocation | null) => {
      if (!to) return
      noteNav(`history ${to.screen}`)
      noteReturn()
      openPage(to)
    },
    [openPage]
  )
  const goToEntry = useCallback((index: number) => returnTo(go(index)), [go, returnTo])
  // From the history as it is now, so two presses before a render go back twice.
  const goBack = useCallback(() => returnTo(step(-1)), [step, returnTo])
  const goForward = useCallback(() => returnTo(step(1)), [step, returnTo])

  useEffect(() => {
    const onGesture = (e: KeyboardEvent | MouseEvent): void => {
      const which = historyGesture(e)
      // Not behind a dialog (Settings), a menu (Back's list, the league menu) or an open list.
      if (!which || document.querySelector(OVERLAYS)) return
      e.preventDefault()
      if (which === 'back') goBack()
      else goForward()
    }
    window.addEventListener('keydown', onGesture)
    window.addEventListener('mouseup', onGesture)
    return () => {
      window.removeEventListener('keydown', onGesture)
      window.removeEventListener('mouseup', onGesture)
    }
  }, [goBack, goForward])

  const shell = useMemo<ShellHistory>(() => {
    const from = cameFrom(history.history)
    return {
      canGoBack: history.canGoBack,
      canGoForward: history.canGoForward,
      onBack: goBack,
      onForward: goForward,
      onGo: goToEntry,
      list: backList(history.history).map(({ index, entry }) => ({
        index,
        league: entry.league,
        leagueName: leagueOf(entry.league).name,
        title: entry.title ?? 'A page',
        season: seasonTag(entry)
      })),
      backTo: history.history.entries[history.history.index - 1]?.title ?? null,
      forwardTo: history.history.entries[history.history.index + 1]?.title ?? null,
      from: from ? { words: placeWords(from.entry), onGo: () => goToEntry(from.index) } : null
    }
  }, [history.history, history.canGoBack, history.canGoForward, goBack, goForward, goToEntry])
  const navVia = useCallback(() => via('nav'), [via])

  useEffect(() => {
    void api.app
      .version()
      .then(setVersion)
      .catch(() => setVersion(null))
  }, [])

  return (
    <PicturesProvider>
      <DevTools screen="home" onGo={goTo}>
        <SessionContext.Provider value={sessions}>
          <FavouritesProvider>
            <StatsApp
              key={league.id}
              focus={focus}
              onApplier={registerShell}
              onFocused={focused}
              update={update}
              version={version}
              onOpenUpdate={() => setUpdateOpen(true)}
              onToggleTheme={toggleTheme}
              onLocation={report}
              history={shell}
              onNavVia={navVia}
              onScrolled={scroll}
              onOpenPage={openPage}
            />
          </FavouritesProvider>
        </SessionContext.Provider>
        <UpdateDialog
          state={update}
          currentVersion={version ?? '?'}
          open={updateOpen}
          onOpenChange={setUpdateOpen}
        />
      </DevTools>
    </PicturesProvider>
  )
}

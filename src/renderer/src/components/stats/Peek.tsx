import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Popover } from 'radix-ui'
import { Check, Plus } from 'lucide-react'
import { PlayerHeadshot } from '@/components/pictures/PlayerHeadshot'
import { TeamLogo } from '@/components/pictures/TeamLogo'
import { FavouriteStar } from '@/components/stats/FavouriteStar'
import { TeamPage } from '@/components/stats/PageHero'
import { EmptyTrack, GlanceBar, GroupReasons } from '@/components/stats/StatLines'
import { belowSample, linesReasons, pairOf, seasonTeam, useLogoTile } from '@/lib/stats/pageTheme'
import {
  CARD_AFTER_REST_MS,
  LEAVE_MS,
  peekKey,
  peekLineQuery,
  peekPoolQuery,
  peekScope,
  peekSelfQuery,
  peekSummary,
  peekTargetOf,
  peekTeamQuery,
  playerBars,
  peekPosition,
  playerPeek,
  scopeWords,
  teamPeek,
  type PeekTarget,
  type PeekView
} from '@/lib/stats/peek'
import { outsideContext } from '@/lib/stats/player'
import { parseLinkData, onLinkRest, REST_MS, type LinkTarget } from '@/lib/linkRest'
import { PeekContext, type PeekApi } from '@/lib/stats/usePeek'
import { useLeague } from '@/lib/stats/league'
import type { StatsScope } from '@/lib/stats/scope'
import { gamesInScope, OVERVIEW_METRICS, teamGames } from '@/lib/stats/team'
import { usePlayerInfo, useSeasonGames, useStatsQuery, type StatsData } from '@/lib/stats/useStats'
import type { StatLine } from '@/lib/stats/dashboard'
import type { ExploreSubject } from '@/lib/stats/explore'
import { compareRoom, type CompareState } from '@/lib/stats/compare'
import { pickWords, type PickOutcome, type PickSubject } from '@/lib/stats/tray'
import { seasonLabel } from '@/lib/stats/league'
import { hasOwnUndo } from '@/lib/undo'
import { cn } from '@/lib/utils'

/**
 * The peek (T1913, D59). One provider per stats screen holds the one card. It hears every rest and
 * leave on a link (`onLinkRest`, T1909's piece) and opens on its own longer rest, counted from the
 * link's; Space on a focused row opens it through `usePeek().toggle`; `usePeek().show(target,
 * element)` is the entry point for anything else.
 *
 * A peek never steals: the card opens on a rest or on Space, never from J, K or the arrows; focus stays
 * where it was unless the reader Tabs into the card; Escape closes it and gives focus back; it sits
 * beside its row, never over it, inside the window; a second name replaces it; and it closes when its
 * name leaves the page (a re-sort, a league switch, a row scrolled out of a virtual list).
 */

export interface PeekActions {
  data: StatsData
  /** The screen's scope: the card reads the season, type and range on screen. */
  scope: StatsScope
  /** The page on show: any change of it closes the card and cancels one waiting. */
  page: string
  onOpenPlayer: (id: string) => void
  onOpenTeam: (id: string) => void
  /** Compare's picks, the tray's (T1916); the card never drops one. */
  compare: CompareState
  /** Adds to the tray or takes out; a refusal is said by the tray. */
  toggleCompare: (s: PickSubject) => PickOutcome
  openCompare: (s: ExploreSubject) => void
}

interface Shown {
  target: PeekTarget
  anchor: HTMLElement
  /** Where focus was when it opened, for Escape to give back and Tab to leave from. */
  origin: Element | null
  via: 'pointer' | 'key'
  /** The page it opened on: on any other page it is gone. */
  page: string
}

const same = (a: PeekTarget, b: PeekTarget): boolean =>
  a.entity === b.entity && a.id === b.id && a.season === b.season

const FOCUSABLE =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'

/** The next element a Tab reaches after `from` in the page's order, outside the card. */
function nextFocusable(from: Element, card: Element | null): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => !card?.contains(el) && el.offsetParent !== null
  )
  const at = all.indexOf(from as HTMLElement)
  return at >= 0 ? (all[at + 1] ?? null) : null
}

const named = (x: Element): boolean => {
  const t = parseLinkData(x.getAttribute('data-link'))
  return t !== null && t.kind !== 'game'
}
/** A row's name: the player's where it holds one beside their team's, else its first. */
const firstNamed = (within: Element): HTMLElement | null => {
  const names = [...within.querySelectorAll<HTMLElement>('[data-link]')].filter(named)
  return names.find((el) => el.dataset.link?.startsWith('player:')) ?? names[0] ?? null
}

/**
 * The name Space opens a card for, from what has the focus (D59, a peek never steals): the focused
 * element when it is itself a player's or team's link; a focused row, its name; a focused list with a
 * marked row (the rail: the row stepped onto, else the player on show), that row's name. Anything
 * else keeps its Space: a star, a game link or any other control, and the body or a container with no
 * selection, where Space scrolls the page.
 */
function spaceTarget(el: EventTarget | null): HTMLElement | null {
  if (!(el instanceof HTMLElement) || el === document.body) return null
  if (el.closest('[data-peek-card]')) return null
  if (el.matches('[data-link]')) return named(el) ? el : null
  if (el.matches('tr, [role="row"]')) return firstNamed(el)
  if (el.matches(CONTROL)) return null
  // A list holding the focus itself, with a row marked as the one it is on.
  if (el.tabIndex >= 0) {
    const marked =
      el.querySelector<HTMLElement>('[data-cursor="true"]') ??
      el.querySelector<HTMLElement>('[aria-current="true"], [aria-selected="true"]')
    if (marked) return named(marked) ? marked : firstNamed(marked)
  }
  return null
}

/**
 * Whether the element shows whole: inside the window and inside each panel that scrolls it, below what
 * covers a panel's top: a table's sticky head, which the element names in its own `scroll-margin-top`.
 */
function inView(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect()
  // Nothing laid out (a document that measures nothing): taken as shown.
  if (r.width === 0 && r.height === 0) return true
  if (r.top < 0 || r.bottom > window.innerHeight) return false
  const covered = parseFloat(getComputedStyle(el).scrollMarginTop) || 0
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p.scrollHeight <= p.clientHeight) continue
    const q = p.getBoundingClientRect()
    if (r.top < q.top + covered - 1 || r.bottom > q.bottom + 1) return false
  }
  return true
}

/** Controls whose Space is their own. */
const CONTROL =
  'a, button, input, select, textarea, summary, [contenteditable], [contenteditable] *, [role="button"], [role="checkbox"], [role="switch"], [role="tab"], [role="menuitem"], [role="option"], [role="radio"]'

type Timer = { current: ReturnType<typeof setTimeout> | null }
const stop = (t: Timer): void => {
  if (t.current !== null) clearTimeout(t.current)
  t.current = null
}

export function PeekProvider({
  actions,
  children
}: {
  actions: PeekActions
  children: React.ReactNode
}): React.JSX.Element {
  const league = useLeague().id
  const [opened, setShown] = useState<Shown | null>(null)
  // A change of page (a press, Back, Forward, a link) closes the card: it shows on its own page only.
  const page = actions.page
  const pageRef = useRef(page)
  // Cleared in render when the page changes, not only hidden: Back then Forward must not bring an old
  // card back onto a page whose name survived the move (the rail, player to player).
  const [onPage, setOnPage] = useState(page)
  if (onPage !== page) {
    setOnPage(page)
    setShown(null)
  }
  const shown = opened && opened.page === page ? opened : null
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingFor = useRef<HTMLElement | null>(null)
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shownRef = useRef<Shown | null>(null)
  const leagueRef = useRef(league)
  // When a key last moved through a list: a rest whose wait it fell in is not the reader's pointer.
  const keyedAt = useRef(-Infinity)
  const actionsRef = useRef(actions)
  useEffect(() => {
    shownRef.current = shown
    leagueRef.current = league
    pageRef.current = page
    actionsRef.current = actions
  })

  // C picks for Compare (T1916) whatever Space would open a card for: the card the focus is in, a
  // focused name or row, the rail's marked player; else the card open on screen. It takes the subject
  // out when picked. Never in a field that types, and never with a modifier (Ctrl+C copies).
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'c' && e.key !== 'C') return
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented) return
      if (hasOwnUndo(e.target)) return
      // A game (its row or its link) names two teams: C there picks neither; a team's own name inside
      // it picks that team.
      if (e.target instanceof HTMLElement && parseLinkData(e.target.dataset.link)?.kind === 'game')
        return
      const inCard = e.target instanceof Element && e.target.closest('[data-peek-card]') !== null
      const element = inCard ? null : spaceTarget(e.target)
      const link = parseLinkData(element?.dataset.link)
      const target =
        element && link
          ? peekTargetOf(link, element, leagueRef.current)
          : (shownRef.current?.target ?? null)
      if (!target) return
      e.preventDefault()
      actionsRef.current.toggleCompare({
        entity: target.entity,
        id: target.id,
        name: target.name,
        // A pick made on a row (not on the card): the row the first pick keeps in view.
        on: element
      })
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const api = useMemo<PeekApi>(() => {
    const open = (link: LinkTarget, element: HTMLElement, via: Shown['via']): void => {
      stop(pending)
      stop(leaving)
      const target = peekTargetOf(link, element, leagueRef.current)
      if (!target || !element.isConnected) return
      setShown({
        target,
        anchor: element,
        via,
        origin: document.activeElement,
        page: pageRef.current
      })
    }
    return {
      show: (link, element, via = 'pointer') => open(link, element, via),
      toggle: (link, element) => {
        const target = peekTargetOf(link, element, leagueRef.current)
        const now = shownRef.current
        if (now && target && same(now.target, target)) {
          stop(pending)
          setShown(null)
        } else open(link, element, 'key')
      },
      close: () => {
        stop(pending)
        stop(leaving)
        setShown(null)
      }
    }
  }, [])

  // The pointer leaving the name or the card: a short grace to cross from one to the other.
  const leave = useMemo(
    () => (): void => {
      stop(leaving)
      leaving.current = setTimeout(() => {
        leaving.current = null
        // A card opened from the keyboard stays until Escape or the focus leaves its row.
        setShown((s) => (s?.via === 'pointer' ? null : s))
      }, LEAVE_MS)
    },
    []
  )
  const stay = useMemo(() => (): void => stop(leaving), [])

  // Every rest on a link: the card opens on its own longer rest, counted from the link's; leaving the
  // link first opens nothing. By then the page has been read ahead (T1909), so the card reads at once.
  useEffect(
    () =>
      onLinkRest(({ phase, target, element }) => {
        if (phase === 'rest') {
          stop(leaving)
          stop(pending)
          if (performance.now() - keyedAt.current < REST_MS + 50) return
          const now = shownRef.current
          const asked = peekTargetOf(target, element, leagueRef.current)
          if (!asked || (now && now.anchor === element && same(now.target, asked))) return
          pendingFor.current = element
          pending.current = setTimeout(() => {
            pending.current = null
            api.show(target, element, 'pointer')
          }, CARD_AFTER_REST_MS)
        } else {
          if (pendingFor.current === element) stop(pending)
          if (shownRef.current?.anchor === element && shownRef.current.via === 'pointer') leave()
        }
      }),
    [api, leave]
  )

  // A press anywhere, or the window losing focus, cancels a card still waiting: a press on a name
  // opens its page, and a card arriving after it would land on the page the press opened.
  useEffect(() => {
    const cancel = (): void => stop(pending)
    document.addEventListener('pointerdown', cancel, { capture: true })
    window.addEventListener('blur', cancel)
    return () => {
      document.removeEventListener('pointerdown', cancel, { capture: true })
      window.removeEventListener('blur', cancel)
    }
  }, [])

  // ... and cancels one still waiting.
  useEffect(() => {
    stop(pending)
    stop(leaving)
  }, [page])

  // Any scroll of the page or of a panel holding the name: the card would be left behind, so it goes.
  const scrolledFrom = shown?.anchor ?? null
  useEffect(() => {
    if (!scrolledFrom) return
    const onScroll = (e: Event): void => {
      const from = e.target
      if (from === document || (from instanceof Node && from.contains(scrolledFrom))) setShown(null)
    }
    window.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => window.removeEventListener('scroll', onScroll, { capture: true })
  }, [scrolledFrom])

  // A key that moves through a list cancels a waiting card and shuts one the pointer opened.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (peekKey(e) !== 'move') return
      keyedAt.current = performance.now()
      stop(pending)
      if (shownRef.current?.via === 'pointer') setShown(null)
    }
    window.addEventListener('keydown', onKey, { capture: true })
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true })
      stop(pending)
      stop(leaving)
    }
  }, [])

  // Space on a focused row opens the card for the name the row is or holds (`data-link`, T1909), and
  // keeps the row's own Space (a button's click) from opening the page. One listener on the document,
  // so no screen wires anything: the rows only carry the links T1909 put on them.
  useEffect(() => {
    let held = false
    const onDown = (e: KeyboardEvent): void => {
      if (peekKey(e) !== 'toggle') {
        held = false
        return
      }
      // Space held down repeats: the card it opened stays as it is, and the page does not scroll.
      if (e.repeat) {
        if (held) e.preventDefault()
        return
      }
      held = false
      const element = spaceTarget(e.target)
      const link = parseLinkData(element?.dataset.link)
      // Nothing is taken from the key until a card is certain: another league's row keeps its Space.
      if (!element || !link || !peekTargetOf(link, element, leagueRef.current)) return
      e.preventDefault()
      e.stopPropagation()
      held = true
      // A focused name scrolled out of view (a long list keeps the focused row drawn, T1909) is brought
      // into view first, and its card opened once that scroll is done: never a card off the screen.
      if (inView(element)) api.toggle(link, element)
      else {
        element.scrollIntoView({ block: 'nearest' })
        requestAnimationFrame(() => requestAnimationFrame(() => api.toggle(link, element)))
      }
    }
    const onUp = (e: KeyboardEvent): void => {
      // A button clicks on Space's release: held back where the press opened the card.
      if (e.key === ' ' && held) {
        e.preventDefault()
        e.stopPropagation()
        held = false
      }
    }
    document.addEventListener('keydown', onDown, { capture: true })
    document.addEventListener('keyup', onUp, { capture: true })
    return () => {
      document.removeEventListener('keydown', onDown, { capture: true })
      document.removeEventListener('keyup', onUp, { capture: true })
    }
  }, [api])

  // The name gone from the page under the card (a re-sort, a league switch, a virtual row), or its
  // element drawn for someone else (a held row re-used by a re-sort, T1909): it closes.
  const anchor = shown?.anchor ?? null
  const shownTarget = shown?.target ?? null
  useEffect(() => {
    if (!anchor || !shownTarget) return
    const check = (): void => {
      const now = parseLinkData(anchor.getAttribute('data-link'))
      const moved = now !== null && (now.kind !== shownTarget.entity || now.id !== shownTarget.id)
      if (!anchor.isConnected || moved) setShown(null)
    }
    const watch = new MutationObserver(check)
    watch.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-link']
    })
    check()
    return () => watch.disconnect()
  }, [anchor, shownTarget])

  return (
    <PeekContext.Provider value={api}>
      {children}
      {shown && (
        <PeekCard
          key={`${shown.target.entity}:${shown.target.id}:${shown.target.season ?? ''}`}
          shown={shown}
          actions={actions}
          api={api}
          stay={stay}
          leave={leave}
        />
      )}
    </PeekContext.Provider>
  )
}

/**
 * The anchor the card is placed against: down, the name's whole row, so the card opens below or above
 * it and never over it; across, the right edge of the name's cell, so the card starts past the column
 * of names, which are the reader's next targets, and covers figures instead. Where the window has no
 * room to the right, Radix slides it back in.
 */
function anchorRect(anchor: HTMLElement): DOMRect {
  const name = anchor.getBoundingClientRect()
  const row = (anchor.closest('tr, [role="row"]') ?? anchor).getBoundingClientRect()
  const cell = anchor.closest('td, th, [role="cell"], [role="gridcell"], [role="rowheader"]')
  const right = Math.max(name.right, cell?.getBoundingClientRect().right ?? name.right)
  return new DOMRect(right + GAP, row.top, 1, row.height)
}

/** Between the name's column and the card's left edge. */
const GAP = 8

function PeekCard({
  shown,
  actions,
  api,
  stay,
  leave
}: {
  shown: Shown
  actions: PeekActions
  api: PeekApi
  stay: () => void
  leave: () => void
}): React.JSX.Element {
  const { target, anchor, origin, via } = shown
  const { data } = actions
  const scope = peekScope(actions.scope, target, data.seasons)
  const words = scopeWords(scope, target.entity, actions.scope, target.seasonType)
  const card = useRef<HTMLDivElement>(null)
  const virtual = useMemo(
    () => ({ current: { getBoundingClientRect: () => anchorRect(anchor) } }),
    [anchor]
  )
  const subject: ExploreSubject = { entity: target.entity, id: target.id }

  // Tab from the row Space opened it on goes into the card; out of the card's last control, on past the
  // row. A card the pointer opened changes nothing about Tab.
  useEffect(() => {
    if (via !== 'key') return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return
      const el = card.current
      if (!el) return
      const inside = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)]
      const active = document.activeElement
      if (!e.shiftKey && origin && active === origin && inside.length) {
        e.preventDefault()
        inside[0].focus()
      } else if (e.shiftKey && active === inside[0] && origin instanceof HTMLElement) {
        e.preventDefault()
        origin.focus()
      } else if (!e.shiftKey && active === inside.at(-1)) {
        e.preventDefault()
        const next = origin ? nextFocusable(origin, el) : null
        api.close()
        next?.focus()
      }
    }
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [origin, api, via])

  // Back on its own name from the card: the card stays, never closed and opened again.
  useEffect(() => {
    anchor.addEventListener('pointerenter', stay)
    return () => anchor.removeEventListener('pointerenter', stay)
  }, [anchor, stay])

  // Gone with the focus in it (its name scrolled away, its row redrawn), the card gives the focus back
  // to where it was, not to the page, so the keys go on working. This runs as the card leaves, while
  // the focus is still in it; a long list keeps that row drawn (T1909), and is not scrolled back to it.
  useLayoutEffect(
    () => () => {
      const active = document.activeElement
      if (
        active?.closest('[data-peek-card]') &&
        origin instanceof HTMLElement &&
        origin.isConnected
      )
        origin.focus({ preventScroll: true })
    },
    [origin]
  )

  const open = (): void => {
    api.close()
    if (target.entity === 'player') actions.onOpenPlayer(target.id)
    else actions.onOpenTeam(target.id)
  }

  return (
    <Popover.Root open onOpenChange={(o) => !o && api.close()}>
      <Popover.Anchor virtualRef={virtual} />
      <Popover.Portal>
        <Popover.Content
          ref={card}
          side="bottom"
          align="start"
          sideOffset={4}
          collisionPadding={8}
          avoidCollisions
          aria-label={`${target.name}, ${words}`}
          data-peek-card={target.entity}
          // How it opened: no card is modal, and the app's key guards (Undo, Back) pass over it.
          data-peek-via={via}
          // The focus stays on the row: the card is there to be read, and Tab reaches it.
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            if (card.current?.contains(document.activeElement) && origin instanceof HTMLElement) {
              origin.focus()
            }
          }}
          onEscapeKeyDown={() => {
            if (card.current?.contains(document.activeElement) && origin instanceof HTMLElement) {
              origin.focus()
            }
          }}
          // The row's own name is not outside: leaving it for the card, or back, keeps the card.
          // A press anywhere outside, its own name included, closes the card and goes on to do what it
          // does: the card is not modal, so the press reaches the name, which acts on it (T1909).
          onPointerEnter={stay}
          onPointerLeave={(e) => {
            if (via !== 'pointer') return
            if (e.relatedTarget instanceof Node && anchor.contains(e.relatedTarget)) return
            leave()
          }}
          className="z-50 w-[320px] max-w-[calc(100vw-16px)] outline-none"
        >
          {target.entity === 'player' ? (
            <PlayerCard
              target={target}
              scope={scope}
              words={words}
              actions={actions}
              subject={subject}
              onOpen={open}
            />
          ) : (
            <TeamCard
              target={target}
              scope={scope}
              words={words}
              actions={actions}
              subject={subject}
              onOpen={open}
            />
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

const FRESH = { keepLast: false }

function PlayerCard({
  target,
  scope,
  words,
  actions,
  subject,
  onOpen
}: CardProps): React.JSX.Element {
  const { data } = actions
  const theLeague = useLeague()
  const league = theLeague.id
  const self = useStatsQuery(peekSelfQuery(target.id, scope), data.version, FRESH)
  const me = self.result?.rows.find((r) => r.id === target.id) ?? null
  // The name as the league writes it: the link's text stands in until it is read.
  const info = usePlayerInfo(target.id, data.version)
  // Ranked among the position the page ranks them in: the season row's, else their own.
  const position = peekPosition(me?.position, info.value?.position)
  const name = info.value?.name ?? me?.name ?? target.name
  // With no position on their season row the page ranks them among their own position: the pool waits
  // for it, so the card asks for one pool, not every position's and then theirs.
  const positionKnown = !!me && (!!me.position || !info.loading)
  const pool = useStatsQuery(
    positionKnown ? peekPoolQuery(position, scope) : null,
    data.version,
    FRESH
  )
  const inPool = !!pool.result?.rows.some((r) => r.id === target.id)
  const bars = playerBars(position, data.byId)
  const line = useStatsQuery(
    me && pool.result && !inPool ? peekLineQuery(target.id, scope, bars) : null,
    data.version,
    FRESH
  )
  const view = playerPeek({
    id: target.id,
    self: self.result,
    pool: pool.result,
    line: line.result,
    byId: data.byId,
    infoPosition: info.value?.position ?? null,
    // The colleges' page reads a missing player alone and says why (`useOwnRow`): the card the same.
    outside: theLeague.manyRows
      ? outsideContext(
          data.seasons,
          scope.season,
          !!theLeague.divisionIOnly,
          position,
          info.value ?? null,
          info.loading
        )
      : undefined,
    error: self.error ?? pool.error ?? line.error
  })
  // Their team that season: a traded player's latest in scope; with no games, the league's colours.
  const colours = pairOf(me ? seasonTeam(data.seasons, scope.season, { code: me.team }) : null)
  return (
    <CardFrame
      colours={colours}
      picture={
        <PlayerHeadshot
          league={league}
          playerId={target.id}
          name={name}
          size={44}
          color={colours.primary}
        />
      }
      target={target}
      name={name}
      words={words}
      season={scope.season}
      view={view}
      actions={actions}
      subject={subject}
      onOpen={onOpen}
    />
  )
}

function TeamCard({
  target,
  scope,
  words,
  actions,
  subject,
  onOpen
}: CardProps): React.JSX.Element {
  const { data } = actions
  const league = useLeague().id
  const tile = useLogoTile()
  const all = useSeasonGames(scope.season, data.version)
  const games = useMemo(
    () => (all.value ? gamesInScope(teamGames(all.value, target.id), scope) : null),
    [all.value, target.id, scope]
  )
  const played = !!games?.some((g) => g.played)
  // The team page's Overview read, the same text while it shows per game.
  const pool = useStatsQuery(
    played ? peekTeamQuery(scope, OVERVIEW_METRICS) : null,
    data.version,
    FRESH
  )
  const team = seasonTeam(data.seasons, scope.season, { id: target.id })
  const view = teamPeek({
    id: target.id,
    games,
    pool: pool.result,
    byId: data.byId,
    error: all.error ?? pool.error
  })
  const colours = pairOf(team)
  const name = team?.name ?? target.name
  return (
    <CardFrame
      colours={colours}
      picture={
        <TeamLogo
          league={league}
          teamId={target.id}
          name={team?.name ?? target.name}
          code={team?.code ?? null}
          size={44}
          color={colours.primary}
          alternate={colours.alternate}
          tile={tile}
          decorative
        />
      }
      target={target}
      name={name}
      words={words}
      season={scope.season}
      view={view}
      actions={actions}
      subject={subject}
      onOpen={onOpen}
    />
  )
}

interface CardProps {
  target: PeekTarget
  scope: StatsScope
  words: string
  actions: PeekActions
  subject: ExploreSubject
  onOpen: () => void
}

function CardFrame({
  colours,
  picture,
  target,
  name,
  words,
  season,
  view,
  actions,
  subject,
  onOpen
}: {
  colours: ReturnType<typeof pairOf>
  picture: React.ReactNode
  target: PeekTarget
  name: string
  words: string
  /** The season the card shows. */
  season: number
  view: PeekView
  actions: PeekActions
  subject: ExploreSubject
  onOpen: () => void
}): React.JSX.Element {
  const room = compareRoom(actions.compare, subject)
  // Refused, the card says why in the tray's own words, once: the press then does nothing, so the
  // tray does not say it again (T1916).
  const refused =
    room === 'other' || room === 'full'
      ? pickWords(room, name, actions.compare, subject.entity)
      : null
  // Added to the tray, which says so in its line (and the seasons Compare reads, where they are more
  // than the card's one). In Compare already, the press opens Compare.
  const onCompare = (): void => {
    if (refused) return
    if (room === 'in') actions.openCompare(subject)
    else actions.toggleCompare({ ...subject, name })
  }
  // The page a press on the name opens is in the screen's season; where that is not the card's, say so.
  const opensOn = actions.scope.season !== season ? seasonLabel(actions.scope.season) : null
  const reading = view.state === 'reading'
  const reasons = reading || view.state !== 'shown' ? [] : linesReasons(view.bars)
  return (
    <TeamPage
      pair={colours}
      className="overflow-hidden rounded-[12px] bg-panel shadow-[0_0_0_1px_var(--line),0_16px_40px_var(--shadow-c)]"
    >
      <div className="page-hero flex items-center gap-3 px-3.5 py-3" data-peek-band="">
        <div aria-hidden="true" className="page-hero-light" />
        <div className="relative" aria-hidden="true">
          {picture}
        </div>
        <div className="relative flex min-w-0 flex-col gap-0.5">
          <span className="lg-display truncate text-[17px] leading-tight" title={name}>
            {name}
          </span>
          <span className="page-hero-sub truncate text-[11.5px] leading-tight">
            {[view.kicker, words].filter(Boolean).join(' · ')}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-2.5 bg-panel px-3.5 pt-2.5 pb-3">
        <div className="flex min-h-[18px] flex-wrap items-baseline gap-x-2 gap-y-0.5">
          {target.entity === 'player' && (view.state === 'shown' || view.state === 'reading') && (
            <span className="text-[10.5px] font-medium tracking-[0.04em] text-fg-3 uppercase">
              Per game
            </span>
          )}
          <span
            data-peek-line=""
            className={cn(
              'min-w-0 font-mono text-[12px] tabular-nums',
              view.state === 'failed'
                ? 'text-bad'
                : view.state === 'none'
                  ? 'text-fg-3'
                  : 'text-fg-2'
            )}
            title={view.line ?? undefined}
          >
            {view.line ?? ''}
          </span>
          {view.margin && (
            <span
              className={cn(
                'ml-auto shrink-0 font-mono text-[11.5px] font-semibold',
                view.margin.tone === 'good'
                  ? 'text-good'
                  : view.margin.tone === 'bad'
                    ? 'text-bad'
                    : 'text-fg-2'
              )}
            >
              {view.margin.text}
            </span>
          )}
        </div>
        {/* Three rows' room while reading, so the card does not grow under the pointer. */}
        {(reading || view.state === 'shown') && (
          <div className="flex flex-col gap-1.5" aria-hidden={reading || undefined}>
            {(reading ? [null, null, null] : view.bars).map((b, i) => (
              <Bar key={b?.metric ?? i} line={b} quiet={reasons.length > 0} />
            ))}
          </div>
        )}
        {/* The reason the card's missing bars share, once (D59); each bar keeps it on hover. */}
        <GroupReasons reasons={reasons} className="leading-snug" />
        {view.note && <p className="m-0 text-[11.5px] leading-snug text-fg-3">{view.note}</p>}
        <div className="flex items-center gap-1.5 pt-0.5">
          <span className="flex size-[30px] items-center justify-center rounded-[7px] shadow-[0_0_0_1px_var(--line)]">
            <FavouriteStar kind={target.entity} id={target.id} name={name} size="sm" />
          </span>
          <button
            type="button"
            aria-pressed={room === 'in'}
            // Refused, it stays in the Tab order so its reason is heard; a press does nothing.
            aria-disabled={refused !== null || undefined}
            aria-describedby={refused ? `peek-refused-${target.id}` : undefined}
            title={refused ?? (room === 'in' ? 'In Compare: open Compare' : 'Add to Compare')}
            onClick={onCompare}
            className="inline-flex h-[30px] cursor-pointer items-center gap-1 rounded-[7px] px-2.5 text-[12px] font-medium text-fg shadow-[0_0_0_1px_var(--line)] outline-none hover:bg-hover focus-visible:shadow-[0_0_0_2px_var(--cobalt)] aria-disabled:cursor-default aria-disabled:text-fg-3 aria-disabled:hover:bg-transparent"
          >
            {room === 'in' ? (
              <Check aria-hidden="true" className="size-3.5" />
            ) : (
              <Plus aria-hidden="true" className="size-3.5" />
            )}
            {room === 'in' ? 'In Compare' : 'Compare'}
          </button>
          {refused && (
            <span
              id={`peek-refused-${target.id}`}
              className="min-w-0 truncate text-[11px] text-fg-3"
            >
              {refused}
            </span>
          )}
          <button
            type="button"
            onClick={onOpen}
            // The card's main action, drawn as the app's primary (the board's Save): the page's ink on its
            // ground, the far end from the panel in every theme, so it never reads as disabled the way a
            // dark team's colour lifted for the Dark theme can.
            className="ml-auto inline-flex h-[30px] cursor-pointer items-center rounded-[7px] bg-[var(--ink)] px-3 text-[12px] font-semibold text-[var(--paper)] outline-none hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cobalt)]"
          >
            {opensOn ? `Open page · ${opensOn}` : 'Open page'}
          </button>
        </div>
        {/* What a screen reader hears when the card opens from the keyboard: the same facts. */}
        <span className="sr-only" role="status">
          {reading
            ? ''
            : [
                peekSummary(name, target.entity === 'player' ? `${words} · per game` : words, view),
                refused
              ]
                .filter(Boolean)
                .join('. ')}
        </span>
      </div>
    </TeamPage>
  )
}

function Bar({
  line,
  quiet
}: {
  line: StatLine | null
  /** The card says its reasons once under the bars: this bar keeps its own on hover only. */
  quiet: boolean
}): React.JSX.Element {
  return (
    <div
      className="grid h-[22px] grid-cols-[52px_52px_minmax(0,1fr)] items-center gap-2.5 text-[11.5px]"
      data-metric={line?.metric}
      title={line?.title || line?.missing || undefined}
    >
      <span className="truncate text-fg-2">{line ? (line.info?.short ?? line.label) : ''}</span>
      <span className="text-right font-mono font-medium tabular-nums">{line?.value ?? ''}</span>
      {line === null ? (
        <span className="block h-2.5 rounded-[5px] bg-panel-2" />
      ) : line.percentile !== null ? (
        <span className="px-[13px]">
          <GlanceBar
            percentile={line.percentile}
            neutral={line.info?.direction === 'neutral'}
            reveal={null}
          />
        </span>
      ) : belowSample(line) || (line.value !== '—' && !line.missing && !line.noRank) ? (
        // Under its sample: an empty track. A bar with a value and a reason (outside the pool) says
        // the reason in its slot instead, never the sample's track; with none established, nothing.
        <span className="px-[13px]">
          <EmptyTrack />
        </span>
      ) : (
        <span title={line.missing ?? undefined} className="truncate text-fg-3">
          {quiet ? <span className="sr-only">{line.missing}</span> : (line.missing ?? '')}
        </span>
      )}
    </div>
  )
}

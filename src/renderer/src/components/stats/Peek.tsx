import { useEffect, useMemo, useRef, useState } from 'react'
import { Popover } from 'radix-ui'
import { Check, Plus } from 'lucide-react'
import { PlayerHeadshot } from '@/components/pictures/PlayerHeadshot'
import { TeamLogo } from '@/components/pictures/TeamLogo'
import { FavouriteStar } from '@/components/stats/FavouriteStar'
import { TeamPage } from '@/components/stats/PageHero'
import { EmptyTrack, GlanceBar } from '@/components/stats/StatLines'
import { belowSample, pairOf, seasonTeam, useLogoTile } from '@/lib/stats/pageTheme'
import {
  LEAVE_MS,
  peekKey,
  peekLineQuery,
  peekPoolQuery,
  peekScope,
  peekSelfQuery,
  peekSummary,
  peekTeamQuery,
  playerBars,
  playerPeek,
  REST_MS,
  scopeWords,
  teamPeek,
  type PeekTarget,
  type PeekView
} from '@/lib/stats/peek'
import { PeekContext, usePeek, type PeekApi } from '@/lib/stats/usePeek'
import { useLeague } from '@/lib/stats/league'
import type { StatsScope } from '@/lib/stats/scope'
import { gamesInScope, OVERVIEW_METRICS, teamGames } from '@/lib/stats/team'
import { useSeasonGames, useStatsQuery, type StatsData } from '@/lib/stats/useStats'
import type { StatLine } from '@/lib/stats/dashboard'
import type { ExploreSubject } from '@/lib/stats/explore'
import { cn } from '@/lib/utils'

/**
 * The peek (T1913, D59). One provider per stats screen holds the one card; a name asks for it with
 * `usePeek().show(target, anchor)`, the one entry point, which T1909's "the pointer rests on a link"
 * calls once it exists. Until then `PeekName` is the box score's own rest on a name.
 *
 * A peek never steals: the card opens on a rest or on Space, never from J, K or the arrows; focus stays
 * where it was unless the reader Tabs into the card; Escape closes it and gives focus back; it sits
 * beside its row, never over it, inside the window.
 */

export interface PeekActions {
  data: StatsData
  /** The screen's scope: the card reads the season, type and range on screen. */
  scope: StatsScope
  onOpenPlayer: (id: string) => void
  onOpenTeam: (id: string) => void
  /** Today's Compare picks (T1916 makes them a tray). */
  inCompare: (s: ExploreSubject) => boolean
  addCompare: (s: ExploreSubject) => void
  openCompare: (s: ExploreSubject) => void
}

interface Shown {
  target: PeekTarget
  anchor: HTMLElement
  /** Where focus was when it opened, for Escape to give back and Tab to leave from. */
  origin: Element | null
  via: 'pointer' | 'key'
}

/** The names a row holds, for Space to find the one its card is for. */
const targets = new WeakMap<Element, PeekTarget>()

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

export function PeekProvider({
  actions,
  children
}: {
  actions: PeekActions
  children: React.ReactNode
}): React.JSX.Element {
  const [shown, setShown] = useState<Shown | null>(null)
  const rest = useRef<ReturnType<typeof setTimeout> | null>(null)
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null)
  const point = useRef<{ x: number; y: number; moved: boolean }>({ x: -1, y: -1, moved: false })
  const stop = (t: { current: ReturnType<typeof setTimeout> | null }): void => {
    if (t.current !== null) clearTimeout(t.current)
    t.current = null
  }
  const shownRef = useRef<Shown | null>(null)
  useEffect(() => {
    shownRef.current = shown
  })

  const api = useMemo<PeekApi>(
    () => ({
      show: (target, anchor, via = 'pointer') => {
        stop(rest)
        stop(leaving)
        setShown({ target, anchor, via, origin: document.activeElement })
      },
      arm: (target, anchor) => {
        stop(leaving)
        stop(rest)
        const open = shownRef.current
        if (open && same(open.target, target)) return
        rest.current = setTimeout(() => {
          rest.current = null
          if (anchor.isConnected) {
            setShown({ target, anchor, via: 'pointer', origin: document.activeElement })
          }
        }, REST_MS)
      },
      leave: () => {
        stop(rest)
        stop(leaving)
        leaving.current = setTimeout(() => {
          leaving.current = null
          // A card opened from the keyboard stays until Escape or the focus leaves its row.
          setShown((s) => (s?.via === 'pointer' ? null : s))
        }, LEAVE_MS)
      },
      toggle: (target, anchor) => {
        stop(rest)
        stop(leaving)
        setShown((s) =>
          s && same(s.target, target)
            ? null
            : { target, anchor, via: 'key', origin: document.activeElement }
        )
      },
      close: () => {
        stop(rest)
        stop(leaving)
        setShown(null)
      },
      moved: () => point.current.moved,
      isOpenFor: (target) => !!shownRef.current && same(shownRef.current.target, target)
    }),
    []
  )

  // The pointer's real moves, read before any name hears the event: a list scrolled by J, K or the
  // wheel under a still pointer sends boundary events with no move, and opens nothing.
  useEffect(() => {
    const onMove = (e: PointerEvent): void => {
      const p = point.current
      p.moved = e.clientX !== p.x || e.clientY !== p.y
      p.x = e.clientX
      p.y = e.clientY
    }
    // A key that moves through a list cancels a rest and shuts a card the pointer opened.
    const onKey = (e: KeyboardEvent): void => {
      if (peekKey(e) !== 'move') return
      stop(rest)
      if (shownRef.current?.via === 'pointer') setShown(null)
    }
    window.addEventListener('pointermove', onMove, { capture: true })
    window.addEventListener('keydown', onKey, { capture: true })
    return () => {
      window.removeEventListener('pointermove', onMove, { capture: true })
      window.removeEventListener('keydown', onKey, { capture: true })
      stop(rest)
      stop(leaving)
    }
  }, [])

  return (
    <PeekContext.Provider value={api}>
      {children}
      {shown && (
        <PeekCard
          key={`${shown.target.entity}:${shown.target.id}:${shown.target.season ?? ''}`}
          shown={shown}
          actions={actions}
          api={api}
        />
      )}
    </PeekContext.Provider>
  )
}

/**
 * A name that opens its card when the pointer rests on it, still, for `REST_MS`. The box score's own
 * (step 1 of T1913); T1909's rest on a link takes its place in step 2. Outside a provider it is the
 * name alone.
 */
export function PeekName({
  target,
  children,
  className
}: {
  target: PeekTarget
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  const peek = usePeek()
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el) targets.set(el, target)
  })
  return (
    <span
      ref={ref}
      data-peek={`${target.entity}:${target.id}`}
      className={cn('min-w-0', className)}
      onPointerMove={(e) => {
        if (!peek || e.pointerType === 'touch' || !peek.moved() || !ref.current) return
        peek.arm(target, ref.current)
      }}
      onPointerLeave={() => peek?.leave()}
    >
      {children}
    </span>
  )
}

/**
 * Space on a focused row inside this area opens the card for the name the row holds (`PeekName`), and
 * keeps the row's own Space (a button's click) from opening the page. Every other key is the row's.
 */
export function PeekKeys({ children }: { children: React.ReactNode }): React.JSX.Element {
  const peek = usePeek()
  const handled = useRef(false)
  const nameIn = (el: EventTarget | null): HTMLElement | null => {
    if (!(el instanceof HTMLElement) || el.matches('input, textarea, select, [contenteditable]')) {
      return null
    }
    return el.matches('[data-peek]') ? el : el.querySelector<HTMLElement>('[data-peek]')
  }
  return (
    <div
      className="contents"
      onKeyDownCapture={(e) => {
        handled.current = false
        if (!peek || peekKey(e) !== 'toggle') return
        const name = nameIn(e.target)
        const target = name ? targets.get(name) : undefined
        if (!name || !target) return
        e.preventDefault()
        e.stopPropagation()
        handled.current = true
        peek.toggle(target, name)
      }}
      onKeyUpCapture={(e) => {
        // A button clicks on Space's release: held back where the press opened the card.
        if (e.key === ' ' && handled.current) {
          e.preventDefault()
          handled.current = false
        }
      }}
    >
      {children}
    </div>
  )
}

/** The anchor the card is placed against: the name across, its whole row down, so it never covers it. */
function anchorRect(anchor: HTMLElement): DOMRect {
  const name = anchor.getBoundingClientRect()
  const row = (anchor.closest('[role="row"]') ?? anchor).getBoundingClientRect()
  return new DOMRect(name.left, row.top, Math.max(1, name.width), row.height)
}

function PeekCard({
  shown,
  actions,
  api
}: {
  shown: Shown
  actions: PeekActions
  api: PeekApi
}): React.JSX.Element {
  const { target, anchor, origin, via } = shown
  const { data } = actions
  const scope = peekScope(actions.scope, target, data.seasons)
  const words = scopeWords(scope, target.entity)
  const card = useRef<HTMLDivElement>(null)
  const virtual = useMemo(
    () => ({ current: { getBoundingClientRect: () => anchorRect(anchor) } }),
    [anchor]
  )
  const subject: ExploreSubject = { entity: target.entity, id: target.id }

  // Tab from the row it opened on goes into the card; out of the card's last control, on past the row.
  useEffect(() => {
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
  }, [origin, api])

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
          onPointerDownOutside={(e) => {
            if (anchor.contains(e.target as Node)) e.preventDefault()
          }}
          onPointerEnter={() => via === 'pointer' && api.arm(target, anchor)}
          onPointerLeave={() => api.leave()}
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
  const league = useLeague().id
  const self = useStatsQuery(peekSelfQuery(target.id, scope), data.version, FRESH)
  const me = self.result?.rows.find((r) => r.id === target.id) ?? null
  const position = me?.position ?? null
  const pool = useStatsQuery(me ? peekPoolQuery(position, scope) : null, data.version, FRESH)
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
          name={target.name}
          size={44}
          color={colours.primary}
        />
      }
      target={target}
      words={words}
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
      words={words}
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
  words,
  view,
  actions,
  subject,
  onOpen
}: {
  colours: ReturnType<typeof pairOf>
  picture: React.ReactNode
  target: PeekTarget
  words: string
  view: PeekView
  actions: PeekActions
  subject: ExploreSubject
  onOpen: () => void
}): React.JSX.Element {
  const compared = actions.inCompare(subject)
  const reading = view.state === 'reading'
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
          <span className="lg-display truncate text-[17px] leading-tight" title={target.name}>
            {target.name}
          </span>
          <span className="page-hero-sub truncate text-[11.5px] leading-tight">
            {[view.kicker, words].filter(Boolean).join(' · ')}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-2.5 bg-panel px-3.5 pt-2.5 pb-3">
        <div className="flex min-h-[18px] flex-wrap items-baseline gap-x-2 gap-y-0.5">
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
              <Bar key={b?.metric ?? i} line={b} />
            ))}
          </div>
        )}
        {view.note && <p className="m-0 text-[11.5px] leading-snug text-fg-3">{view.note}</p>}
        <div className="flex items-center gap-1.5 pt-0.5">
          <span className="flex size-[30px] items-center justify-center rounded-[7px] shadow-[0_0_0_1px_var(--line)]">
            <FavouriteStar kind={target.entity} id={target.id} name={target.name} size="sm" />
          </span>
          <button
            type="button"
            aria-pressed={compared}
            title={compared ? 'In Compare: open Compare' : 'Add to Compare'}
            onClick={() => (compared ? actions.openCompare(subject) : actions.addCompare(subject))}
            className="inline-flex h-[30px] cursor-pointer items-center gap-1 rounded-[7px] px-2.5 text-[12px] font-medium text-fg shadow-[0_0_0_1px_var(--line)] hover:bg-hover"
          >
            {compared ? (
              <Check aria-hidden="true" className="size-3.5" />
            ) : (
              <Plus aria-hidden="true" className="size-3.5" />
            )}
            {compared ? 'In Compare' : 'Compare'}
          </button>
          <button
            type="button"
            onClick={onOpen}
            className="ml-auto inline-flex h-[30px] cursor-pointer items-center rounded-[7px] bg-cobalt px-3 text-[12px] font-semibold text-on-cobalt hover:brightness-110"
          >
            Open page
          </button>
        </div>
        {/* What a screen reader hears when the card opens from the keyboard: the same facts. */}
        <span className="sr-only" role="status">
          {reading ? '' : peekSummary(target.name, words, view)}
        </span>
      </div>
    </TeamPage>
  )
}

function Bar({ line }: { line: StatLine | null }): React.JSX.Element {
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
          <GlanceBar percentile={line.percentile} neutral={line.info?.direction === 'neutral'} />
        </span>
      ) : belowSample(line) || line.value !== '—' ? (
        <span className="px-[13px]">
          <EmptyTrack />
        </span>
      ) : (
        <span className="truncate text-fg-3">{line.missing ?? ''}</span>
      )}
    </div>
  )
}

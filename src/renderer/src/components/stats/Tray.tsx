import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, Plus, X } from 'lucide-react'
import { PlayerHeadshot } from '@/components/pictures/PlayerHeadshot'
import { TeamLogo } from '@/components/pictures/TeamLogo'
import { StatsButton } from '@/components/stats/controls'
import { linkRest } from '@/lib/linkRest'
import { picksMade, trayRises } from '@/lib/motion'
import type { CompareState } from '@/lib/stats/compare'
import { isPicked, pickCount, refusalWords } from '@/lib/stats/tray'
import { TRAY_PX, useTray, type Tray } from '@/lib/stats/useTray'
import { usePlayerInfo, type StatsData } from '@/lib/stats/useStats'
import { cn } from '@/lib/utils'
import type { LeagueId } from '@shared/leagues'
import type { Entity } from '@shared/stats/types'

/**
 * The Compare tray (T1916, D59): Compare's own picks (`lib/stats/tray.ts`), and every way of making
 * one. The shell holds the picks; this file gives them to the rows, the peek, the headers and the chart,
 * says each pick once in a polite line, and draws the bar at the foot of the league's screens.
 */

/** A pick's name and picture: a player's from their own record, a team's from the season's teams. */
function useSubjectName(
  entity: Entity,
  id: string | null,
  data: StatsData,
  /** The name the pick was made with, until (or unless) the record loads. */
  given: string | null
): { name: string; team: string | null } {
  const info = usePlayerInfo(entity === 'player' ? id : null, data.version)
  if (!id) return { name: '', team: null }
  if (entity === 'player')
    return { name: info.value?.name ?? given ?? '…', team: info.value?.team?.code ?? null }
  for (const s of [...data.seasons].reverse()) {
    const t = s.teams.find((x) => x.id === id)
    if (t) return { name: t.name, team: t.code }
  }
  return { name: given ?? id, team: null }
}

/** How long a pick's line shows in the bar. */
const NOTE_MS = 4000

/**
 * The bar at the foot of the league's screens (T1916): each pick with its picture and name, removable;
 * Clear; and Compare. Laid out under the screen, not over it. Absent while nothing is picked; the line
 * said for a pick stays mounted, so the first pick is heard too.
 */
export function TrayBar({
  tray,
  data,
  shown,
  onOpenPlayer,
  onOpenTeam
}: {
  tray: Tray
  data: StatsData
  /** False on Compare, whose slot cards are the same picks. */
  shown: boolean
  /** A pick's name opens its page, as a name anywhere does. */
  onOpenPlayer: (id: string) => void
  onOpenTeam: (id: string) => void
}): React.JSX.Element {
  const { state } = tray
  const n = pickCount(state)
  // The line shows for a few seconds in the bar; the live region keeps it for a screen reader.
  const [over, setOver] = useState(0)
  useEffect(() => {
    if (!tray.said.at) return
    const t = setTimeout(() => setOver(tray.said.at), NOTE_MS)
    return () => clearTimeout(t)
  }, [tray.said.at])
  const note = tray.said.at > over ? tray.said.text : ''
  const what = state.entity === 'player' ? 'players' : 'teams'
  const bar = useRef<HTMLElement>(null)
  const focusProps = useFocusAfterRemoval(state, bar, shown)
  // Brought in by a pointer pick while it is shown, the bar rises 8 px, opaque throughout (T1908); its
  // height is taken at once. Not when it is shown again with picks in it (back from Compare, another
  // screen), nor by a key. The rise ends by a timer, not `animationend`, which never comes where the
  // level draws no animation; a tray not shown is not rising.
  // An undo bringing picks back (by Ctrl+Z or the toast's button) makes no pick, so it does not rise.
  const [seen, setSeen] = useState(() => ({ n, rising: false, picks: picksMade() }))
  let rising = seen.rising
  if (seen.n !== n) {
    const picks = picksMade()
    rising = shown && trayRises(seen.n, n, rising, picks !== seen.picks)
    setSeen({ n, rising, picks })
  } else if (rising && !shown) {
    rising = false
    setSeen({ ...seen, rising })
  }
  useEffect(() => {
    if (!rising) return
    // The rise (base, 160 ms) and a frame's margin.
    const t = setTimeout(() => setSeen((was) => ({ ...was, rising: false })), RISE_MS)
    return () => clearTimeout(t)
  }, [rising])
  return (
    <>
      {/* Polite, without the status role the undo toast's region has: one line said per pick. Two
          regions taking turns, so a line the same as the last is heard again (a region whose text
          does not change says nothing). */}
      {[0, 1].map((k) => (
        <div key={k} aria-live="polite" aria-atomic="true" className="sr-only" data-tray-live={k}>
          {tray.said.live && tray.said.n % 2 === k ? tray.said.text : ''}
        </div>
      ))}
      {shown && n > 0 && (
        <section
          aria-label={`Compare tray, ${n} ${n === 1 ? what.slice(0, -1) : what}`}
          data-tray=""
          ref={bar}
          {...focusProps}
          style={{ height: TRAY_PX }}
          className={cn(
            'flex flex-none items-center gap-2.5 border-t border-line bg-panel px-4',
            rising && 'm-rise'
          )}
        >
          <span className="text-[11.5px] font-semibold tracking-[0.04em] text-fg-2 uppercase">
            Compare
          </span>
          <ul className="m-0 flex min-w-0 list-none items-center gap-1.5 p-0">
            {state.slots.map((id, k) =>
              id ? (
                <TrayPick
                  key={id}
                  entity={state.entity}
                  id={id}
                  slot={k}
                  data={data}
                  league={tray.league}
                  given={tray.nameOf(id)}
                  onRemove={(name) => tray.remove(id, name)}
                  onOpen={() => (state.entity === 'team' ? onOpenTeam(id) : onOpenPlayer(id))}
                />
              ) : null
            )}
          </ul>
          <span
            aria-hidden="true"
            className="min-w-0 truncate text-[11.5px] text-fg-3"
            data-tray-note=""
          >
            {note || `${n} of ${state.slots.length}`}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            <StatsButton
              onClick={tray.clear}
              data-tray-clear=""
              title="Take every pick out of Compare"
            >
              Clear
            </StatsButton>
            <StatsButton
              onClick={tray.open}
              title="Open Compare with these picks"
              className="border-transparent bg-cobalt font-semibold text-on-cobalt hover:bg-cobalt"
            >
              Compare
            </StatsButton>
          </div>
        </section>
      )}
    </>
  )
}

/** A removal asked for by keyboard: the pick it was asked on (none for Clear), and when. */
interface KeyedRemoval {
  pick: string | null
  at: number
}

/** How long after its key a removal still counts as made by keyboard (Space acts on its release). */
const KEYED_MS = 1000

/**
 * Keeps the keyboard in place when a pick goes from the tray by keyboard (Enter or Space on its
 * remove or on Clear, C on its name): the focus goes to the next pick's name, else the previous
 * one's, and when the tray empties, to the nav's button for the page on screen, where a change of
 * page leaves it. "By keyboard" is read from the key event itself, before the removal it makes; a
 * removal by pointer leaves the focus to fall where it does on main, and so do picks brought back by
 * Undo or taken out from elsewhere.
 */
function useFocusAfterRemoval(
  state: CompareState,
  bar: React.RefObject<HTMLElement | null>,
  shown: boolean
): Pick<React.HTMLAttributes<HTMLElement>, 'onKeyDown' | 'onPointerDown'> {
  const keyed = useRef<KeyedRemoval | null>(null)
  // A bar taken away with its picks kept (Compare opened) has no removal pending.
  useEffect(() => {
    if (!shown) keyed.current = null
  }, [shown])
  const ids = state.slots.filter((x): x is string => x !== null)
  const key = ids.join(' ')
  const before = useRef(ids)
  useLayoutEffect(() => {
    const prev = before.current
    const now = key ? key.split(' ') : []
    before.current = now
    const asked = keyed.current
    if (!asked || !prev.some((id) => !now.includes(id))) return
    keyed.current = null
    if (Date.now() - asked.at > KEYED_MS) return
    // Only when the focus fell with what went: never taken from wherever else it is.
    const active = document.activeElement
    if (active instanceof HTMLElement && active !== document.body && active.isConnected) return
    const at = asked.pick ? prev.indexOf(asked.pick) : -1
    const next =
      at < 0
        ? now[0]
        : (prev.slice(at + 1).find((id) => now.includes(id)) ??
          prev
            .slice(0, at)
            .reverse()
            .find((id) => now.includes(id)))
    const target = next
      ? [...(bar.current?.querySelectorAll('[data-tray-pick]') ?? [])]
          .find((li) => li.getAttribute('data-tray-pick') === next)
          ?.querySelector<HTMLElement>('button[data-name]')
      : document.querySelector<HTMLElement>('nav button[aria-current="page"]')
    target?.focus()
  }, [key, bar])
  return {
    onKeyDown: (e) => {
      // Before the removal the key makes: Enter or Space presses the button, C (Peek's, on the
      // document) takes the name's pick out.
      const press = e.key === 'Enter' || e.key === ' '
      const c = (e.key === 'c' || e.key === 'C') && !e.ctrlKey && !e.metaKey && !e.altKey
      if (!press && !c) return
      const el = e.target as HTMLElement
      const pick = el.closest('[data-tray-pick]')?.getAttribute('data-tray-pick') ?? null
      const removes = press
        ? el.matches('[data-tray-remove], [data-tray-clear]')
        : el.matches('button[data-name]')
      keyed.current = removes ? { pick, at: Date.now() } : null
    },
    // A press of the pointer is no keyboard removal, whatever key came before it.
    onPointerDown: () => {
      keyed.current = null
    }
  }
}

/** One pick in the tray: its slot's colour ring, picture, name (a link like any other) and a remove. */
function TrayPick({
  entity,
  id,
  slot,
  data,
  league,
  given,
  onRemove,
  onOpen
}: {
  entity: Entity
  id: string
  slot: number
  data: StatsData
  league: LeagueId
  given: string | null
  onRemove: (name: string) => void
  onOpen: () => void
}): React.JSX.Element {
  const { name, team } = useSubjectName(entity, id, data, given)
  return (
    <li
      data-tray-pick={id}
      className="flex h-8 items-center gap-1.5 rounded-[16px] bg-paper pr-1 pl-1 shadow-[0_0_0_1px_var(--line)]"
    >
      <span
        className="flex rounded-full"
        style={{ boxShadow: `0 0 0 2px var(--s${slot + 1})` }}
        aria-hidden="true"
      >
        {entity === 'player' ? (
          <PlayerHeadshot league={league} playerId={id} name={name} size={24} />
        ) : (
          <TeamLogo league={league} teamId={id} name={name} code={team} size={24} decorative />
        )}
      </span>
      {/* A name like any other: a press opens the page, it takes the focus, Space peeks and C on it
          takes it out of the tray. */}
      <button
        type="button"
        {...linkRest({ kind: entity, id, league })}
        data-name={name}
        onClick={onOpen}
        className="max-w-[150px] cursor-pointer truncate rounded-[4px] text-[12.5px] font-medium outline-none hover:underline focus-visible:shadow-[0_0_0_2px_var(--ring)]"
        title={name}
      >
        {name}
      </button>
      <button
        type="button"
        aria-label={`Remove ${name} from Compare`}
        title={`Remove ${name} from Compare`}
        data-tray-remove=""
        onClick={() => onRemove(name)}
        className="flex size-6 cursor-pointer items-center justify-center rounded-full text-fg-3 outline-none hover:bg-hover hover:text-fg focus-visible:shadow-[0_0_0_2px_var(--ring)]"
      >
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </li>
  )
}

/**
 * A row's pick (T1916): quiet, shown while its row (a `group/fav`) is hovered or holds the focus, and
 * always once picked. Out of the Tab order: the row's stops stay its star and its name, so Tab through
 * a long list is as it was, and the keyboard picks with C on the name. Its press is its own.
 */
export function PickButton({
  entity,
  id,
  name,
  className
}: {
  entity: Entity
  id: string
  name: string
  className?: string
}): React.JSX.Element | null {
  const tray = useTray()
  if (!tray) return null
  const on = isPicked(tray.state, { entity, id })
  const room = on ? null : refusal(tray.state, entity)
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from Compare` : `Add ${name} to Compare`}
      title={on ? `In Compare: remove ${name}` : (room ?? `Add ${name} to Compare`)}
      data-pick={on ? 'true' : 'false'}
      data-pick-id={id}
      onClick={(e) => {
        e.stopPropagation()
        tray.toggle({ entity, id, name, on: e.currentTarget })
      }}
      className={cn(
        'inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-[5px] outline-none',
        on
          ? 'bg-cobalt text-on-cobalt'
          : 'text-fg-3 opacity-0 shadow-[0_0_0_1px_var(--line)] group-focus-within/fav:opacity-100 group-hover/fav:opacity-100 hover:bg-hover hover:text-fg',
        className
      )}
    >
      {on ? (
        <Check aria-hidden="true" className="size-3" strokeWidth={2.5} />
      ) : (
        <Plus aria-hidden="true" className="size-3" strokeWidth={2.5} />
      )}
    </button>
  )
}

/** Why a subject of this kind cannot be added now, or null when it can. */
function refusal(state: CompareState, entity: Entity): string | null {
  const n = pickCount(state)
  if (state.entity !== entity && n > 0) return refusalWords(state, 'other')
  if (n >= state.slots.length) return refusalWords(state, 'full')
  return null
}

/**
 * A dashboard header's Compare (T1916): a toggle of the page's player or team in the tray, "Compare"
 * or "In Compare". It no longer opens Compare or replaces a pick: the tray's Compare does that.
 */
export function CompareToggle({
  entity,
  id,
  name
}: {
  entity: Entity
  id: string
  name: string
}): React.JSX.Element | null {
  const tray = useTray()
  if (!tray) return null
  const on = isPicked(tray.state, { entity, id })
  const room = on ? null : refusal(tray.state, entity)
  return (
    <StatsButton
      aria-pressed={on}
      aria-disabled={room !== null || undefined}
      data-compare-toggle=""
      onClick={() => tray.toggle({ entity, id, name })}
      title={on ? `${name} is in Compare: take them out` : (room ?? `Add ${name} to Compare`)}
      className={cn(on && 'border-cobalt bg-cobalt-soft', room && 'text-fg-3')}
    >
      {on ? (
        <Check aria-hidden="true" className="size-3.5" />
      ) : (
        <Plus aria-hidden="true" className="size-3.5" />
      )}
      {on ? 'In Compare' : 'Compare'}
    </StatsButton>
  )
}

const RISE_MS = 200

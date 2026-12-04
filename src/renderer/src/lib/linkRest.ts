import { useEffect, useMemo } from 'react'
import type { LeagueId } from '@shared/leagues'

/**
 * The pointer resting on a link (D58, D59; T1909). Built once, for every name and game link: a page is
 * read ahead when the pointer rests on its link (T1909), and the peek card opens on the same rest
 * (T1913). A rest is the pointer moved onto the link by the reader and kept there for `REST_MS`; a pass
 * over is shorter and does nothing, and leaving cancels. Nothing comes from the keyboard: focus, J, K
 * and the arrows never rest, and neither do rows scrolled under a pointer that has not moved, since only
 * a pointer move of the reader's own (`movementX` or `movementY` not zero) arms the wait.
 *
 * There is one pointer, so there is one wait and one rest at a time, held here rather than per link:
 * a row drawn in a loop takes `linkRest(target)`, a component `useLinkRest(target)`; both spread the
 * same handlers. A link removed while rested on (its page opened, its row re-sorted or scrolled away)
 * is left as soon as it goes, so a `leave` always follows a `rest` for the same element.
 */

/** What a link opens: a player's, a team's or a game's page in a league. */
export interface LinkTarget {
  kind: 'player' | 'team' | 'game'
  id: string
  league: LeagueId
}

const KINDS = new Set<LinkTarget['kind']>(['player', 'team', 'game'])

/**
 * A target in the stable string form a link's element carries as `data-link`: `kind:id:league`. The
 * peek finds the link a focused row holds by it (T1913). Ids hold no colon.
 */
export const linkData = (t: LinkTarget): string => `${t.kind}:${t.id}:${t.league}`

/** `linkData` read back; null for anything not in its form. */
export function parseLinkData(text: string | null | undefined): LinkTarget | null {
  const parts = text?.split(':') ?? []
  if (parts.length !== 3 || !parts[1] || !parts[2]) return null
  const [kind, id, league] = parts
  if (!KINDS.has(kind as LinkTarget['kind'])) return null
  return { kind: kind as LinkTarget['kind'], id, league: league as LeagueId }
}

/** How long the pointer stays on a link before it counts as resting there. */
export const REST_MS = 150

export interface LinkRest {
  /** `rest` once the pointer has rested on the link; `leave` when it leaves a link it rested on. */
  phase: 'rest' | 'leave'
  target: LinkTarget
  /** The link's element, for a card to be placed against. */
  element: HTMLElement
}

type Listener = (rest: LinkRest) => void
const listeners = new Set<Listener>()

/** Hears every rest and leave on a link; returns the call that stops it. Read-ahead and the peek use it. */
export function onLinkRest(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function tell(rest: LinkRest): void {
  for (const l of listeners) l(rest)
}

const keyOf = (t: LinkTarget): string => `${t.league}|${t.kind}|${t.id}`

let timer: ReturnType<typeof setTimeout> | null = null
let waiting: { target: LinkTarget; element: HTMLElement } | null = null
let rested: LinkRest | null = null

function cancel(): void {
  if (timer) clearTimeout(timer)
  timer = null
  waiting = null
}

/**
 * While a link is rested on, its removal from the page is watched: a re-sort, a league switch or a
 * virtual list's row going under a still pointer ends the rest at once, so every `rest` is followed
 * by its `leave` (T1913's card hangs on it).
 */
let watch: MutationObserver | null = null

function leave(): void {
  cancel()
  watch?.disconnect()
  watch = null
  if (!rested) return
  const was = rested
  rested = null
  tell({ ...was, phase: 'leave' })
}

function restOn(target: LinkTarget, element: HTMLElement): void {
  rested = { phase: 'rest', target, element }
  if (typeof MutationObserver !== 'undefined') {
    watch = new MutationObserver(() => {
      if (rested && !rested.element.isConnected) leave()
    })
    watch.observe(document.body, { childList: true, subtree: true })
  }
  tell(rested)
}

/** Ends the wait or the rest on `key`'s link: its target changed, or it is gone. */
function leaveIf(key: string): void {
  if (waiting && keyOf(waiting.target) === key) cancel()
  if (rested && keyOf(rested.target) === key) leave()
}

if (typeof window !== 'undefined') {
  // A link removed while waited or rested on gets no pointerleave: the next move anywhere ends it.
  window.addEventListener(
    'pointermove',
    (e) => {
      const on = (el: HTMLElement): boolean =>
        el.isConnected && e.target instanceof Node && el.contains(e.target)
      if (waiting && !on(waiting.element)) cancel()
      if (rested && !on(rested.element)) leave()
    },
    true
  )
}

/** The handlers to spread on a link's element. */
export interface LinkRestProps {
  /** The target as `linkData` writes it; absent on a link that opens nothing. */
  'data-link'?: string
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => void
  onPointerLeave: (e: React.PointerEvent<HTMLElement>) => void
  onPointerDown: () => void
}

const NONE: LinkRestProps = {
  onPointerMove: () => {},
  onPointerLeave: () => {},
  onPointerDown: () => {}
}

/**
 * Makes a link a place to rest, for a link drawn in a loop: spread the handlers on its element.
 * `target` null is a link that opens nothing yet. A press ends the wait without a rest: the page opens
 * anyway.
 */
export function linkRest(target: LinkTarget | null): LinkRestProps {
  if (!target) return NONE
  const key = keyOf(target)
  return {
    'data-link': linkData(target),
    onPointerMove: (e) => {
      // Touch has no resting pointer; a synthetic move (rows scrolled under a still pointer) has no
      // movement. Either way it is not the reader's own move.
      if (e.pointerType === 'touch' || (e.movementX === 0 && e.movementY === 0)) return
      const element = e.currentTarget
      if (rested?.element === element && keyOf(rested.target) === key) return
      if (waiting?.element === element && keyOf(waiting.target) === key) return
      leave()
      waiting = { target, element }
      timer = setTimeout(() => {
        timer = null
        const was = waiting
        waiting = null
        if (!was || !was.element.isConnected) return
        restOn(was.target, was.element)
      }, REST_MS)
    },
    onPointerLeave: (e) => {
      if (waiting?.element === e.currentTarget || rested?.element === e.currentTarget) leave()
    },
    onPointerDown: cancel
  }
}

/** `linkRest` for a component: the same handlers, and its rest left when its target changes or it goes. */
export function useLinkRest(target: LinkTarget | null): LinkRestProps {
  const key = target ? keyOf(target) : null
  useEffect(() => {
    if (key === null) return
    return () => leaveIf(key)
  }, [key])
  // The handlers change only with what the link opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => linkRest(target), [key])
}

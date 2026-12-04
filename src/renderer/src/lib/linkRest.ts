import { useEffect, useMemo, useState } from 'react'
import type { LeagueId } from '@shared/leagues'

/**
 * The pointer resting on a link (D58, D59; T1909). Built once, for every name and game link: a page is
 * read ahead when the pointer rests on its link (T1909), and the peek card opens on the same rest
 * (T1913). A rest is the pointer moved onto the link by the reader and then held still on it for
 * `REST_MS`: a move of more than `STILL_PX` starts the wait again, so a pointer drawn slowly down a
 * board passes its names without resting on any. A pass over does nothing, and leaving cancels. Nothing comes from the keyboard: focus, J, K
 * and the arrows never rest, and neither do rows scrolled under a pointer that has not moved, since only
 * a pointer move of the reader's own (`movementX` or `movementY` not zero) arms the wait.
 *
 * There is one pointer, so there is one wait and one rest at a time, held here rather than per link:
 * a row drawn in a loop takes `linkRest(target)`, a component `useLinkRest(target)`; both spread the
 * same handlers. A link removed while rested on (its page opened, its row re-sorted or scrolled away)
 * is left as soon as it goes, and so is one whose element is given another target (a row in a loop
 * drawn for someone else), so a `leave` always follows a `rest` for the same element. A component's
 * rest is left when that component's target changes or it unmounts, and only that component's: the
 * same player in two boards are two links.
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
 * peek finds the link a focused row holds by it (T1913). The kind and the league hold no colon; an id
 * may, so it is read back as everything between the first colon and the last.
 */
export const linkData = (t: LinkTarget): string => `${t.kind}:${t.id}:${t.league}`

/** `linkData` read back; null for anything not in its form. */
export function parseLinkData(text: string | null | undefined): LinkTarget | null {
  if (!text) return null
  const first = text.indexOf(':')
  const last = text.lastIndexOf(':')
  if (first < 0 || last === first) return null
  const kind = text.slice(0, first)
  const id = text.slice(first + 1, last)
  const league = text.slice(last + 1)
  if (!id || !league) return null
  if (!KINDS.has(kind as LinkTarget['kind'])) return null
  return { kind: kind as LinkTarget['kind'], id, league: league as LeagueId }
}

/** How long the pointer stays still on a link before it counts as resting there. */
export const REST_MS = 150
/** How far the pointer may drift, in pixels, and still count as still. */
export const STILL_PX = 4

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

/** Who armed a wait or a rest: a component's `useLinkRest`, or none for a link drawn in a loop. */
type Owner = object | null

let timer: ReturnType<typeof setTimeout> | null = null
let waiting: {
  target: LinkTarget
  element: HTMLElement
  owner: Owner
  x: number
  y: number
} | null = null
let rested: (LinkRest & { owner: Owner }) | null = null

/** Whether `element` still shows `target`: in the page and carrying its `data-link`. */
const shows = (element: HTMLElement, target: LinkTarget): boolean =>
  element.isConnected && element.getAttribute('data-link') === linkData(target)

function cancel(): void {
  if (timer) clearTimeout(timer)
  timer = null
  waiting = null
}

/**
 * While a link is rested on, its removal from the page is watched, and its `data-link`: a re-sort, a
 * league switch, a virtual list's row going under a still pointer or a row drawn again for someone
 * else ends the rest at once, so every `rest` is followed by its `leave` (T1913's card hangs on it).
 */
let watch: MutationObserver | null = null

function leave(): void {
  cancel()
  watch?.disconnect()
  watch = null
  if (!rested) return
  const was = rested
  rested = null
  tell({ phase: 'leave', target: was.target, element: was.element })
}

function restOn(target: LinkTarget, element: HTMLElement, owner: Owner): void {
  rested = { phase: 'rest', target, element, owner }
  if (typeof MutationObserver !== 'undefined') {
    watch = new MutationObserver(() => {
      if (rested && !shows(rested.element, rested.target)) leave()
    })
    watch.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-link']
    })
  }
  tell({ phase: 'rest', target, element })
}

/** Ends the wait or the rest a component armed for `key`: its target changed, or it is gone. */
function leaveIf(owner: object, key: string): void {
  if (waiting?.owner === owner && keyOf(waiting.target) === key) cancel()
  if (rested?.owner === owner && keyOf(rested.target) === key) leave()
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
  return armed(target, null)
}

function armed(target: LinkTarget | null, owner: Owner): LinkRestProps {
  if (!target) return NONE
  const key = keyOf(target)
  const wait = (): void => {
    timer = setTimeout(() => {
      timer = null
      const was = waiting
      waiting = null
      if (!was || !shows(was.element, was.target)) return
      restOn(was.target, was.element, was.owner)
    }, REST_MS)
  }
  return {
    'data-link': linkData(target),
    onPointerMove: (e) => {
      // Touch has no resting pointer; a synthetic move (rows scrolled under a still pointer) has no
      // movement. Either way it is not the reader's own move.
      if (e.pointerType === 'touch' || (e.movementX === 0 && e.movementY === 0)) return
      const element = e.currentTarget
      if (rested?.element === element && keyOf(rested.target) === key) return
      if (waiting?.element === element && keyOf(waiting.target) === key) {
        // Still moving: the rest is counted from where the pointer stops.
        if (Math.hypot(e.clientX - waiting.x, e.clientY - waiting.y) <= STILL_PX) return
        if (timer) clearTimeout(timer)
        waiting.x = e.clientX
        waiting.y = e.clientY
        wait()
        return
      }
      leave()
      waiting = { target, element, owner, x: e.clientX, y: e.clientY }
      wait()
    },
    onPointerLeave: (e) => {
      if (waiting?.element === e.currentTarget || rested?.element === e.currentTarget) leave()
    },
    onPointerDown: cancel
  }
}

/** `linkRest` for a component: the same handlers, and its rest left when its target changes or it goes. */
export function useLinkRest(target: LinkTarget | null): LinkRestProps {
  const [owner] = useState(() => ({}))
  const key = target ? keyOf(target) : null
  useEffect(() => {
    if (key === null) return
    return () => leaveIf(owner, key)
  }, [owner, key])
  // The handlers change only with what the link opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => armed(target, owner), [key])
}

/** Ends any wait or rest without telling anyone: for tests, between them. */
export function forgetLinkRest(): void {
  if (timer) clearTimeout(timer)
  timer = null
  waiting = null
  rested = null
  watch?.disconnect()
  watch = null
}

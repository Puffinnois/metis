import { useEffect, useMemo, useRef } from 'react'
import type { LeagueId } from '@shared/leagues'

/**
 * The pointer resting on a link (D58, D59; T1909). Built once, for every name and game link: a page is
 * read ahead when the pointer rests on its link (T1909), and the peek card opens on the same rest
 * (T1913). A rest is the pointer moved onto the link by the reader and kept there for `REST_MS`; a pass
 * over is shorter and does nothing, and leaving cancels. Nothing comes from the keyboard: focus, J, K
 * and the arrows never rest, and neither do rows scrolled under a pointer that has not moved, since only
 * a pointer move of the reader's own (`movementX` or `movementY` not zero) arms the wait.
 */

/** What a link opens: a player's, a team's or a game's page in a league. */
export interface LinkTarget {
  kind: 'player' | 'team' | 'game'
  id: string
  league: LeagueId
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

/** The handlers to spread on a link's element. */
export interface LinkRestProps {
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => void
  onPointerLeave: (e: React.PointerEvent<HTMLElement>) => void
  onPointerDown: () => void
}

/**
 * Makes a link a place to rest: spread the handlers on its element. `target` null is a link that opens
 * nothing yet (the handlers do nothing). A press ends the wait without a rest: the page opens anyway.
 */
export function useLinkRest(target: LinkTarget | null): LinkRestProps {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const rested = useRef<LinkRest | null>(null)
  const latest = useRef(target)
  useEffect(() => {
    latest.current = target
  })
  const key = target ? `${target.league}|${target.kind}|${target.id}` : null

  useEffect(() => {
    const stop = (): void => {
      if (timer.current) clearTimeout(timer.current)
      timer.current = null
      if (rested.current) tell({ ...rested.current, phase: 'leave' })
      rested.current = null
    }
    return stop
  }, [key])

  return useMemo<LinkRestProps>(() => {
    const cancel = (): void => {
      if (timer.current) clearTimeout(timer.current)
      timer.current = null
    }
    return {
      onPointerMove: (e) => {
        // Touch has no resting pointer; a synthetic move (rows scrolled under a still pointer) has no
        // movement. Either way it is not the reader's own move.
        if (e.pointerType === 'touch' || (e.movementX === 0 && e.movementY === 0)) return
        if (timer.current || rested.current || !latest.current) return
        const element = e.currentTarget
        timer.current = setTimeout(() => {
          timer.current = null
          const now = latest.current
          if (!now || !element.isConnected) return
          rested.current = { phase: 'rest', target: now, element }
          tell(rested.current)
        }, REST_MS)
      },
      onPointerLeave: () => {
        cancel()
        if (rested.current) tell({ ...rested.current, phase: 'leave' })
        rested.current = null
      },
      onPointerDown: cancel
    }
  }, [])
}

import { useEffect, useMemo, useRef } from 'react'
import type { LeagueId } from '@shared/leagues'

/**
 * A stand-in for T1909's `lib/linkRest.ts` (the pointer resting on a link), with its shape: the same
 * `LinkTarget`, `REST_MS`, `useLinkRest` and `onLinkRest`, so the peek's step 2 is only an import of the
 * real one and this file's deletion (T1913). Used by the box score's names alone until then.
 *
 * One addition the real piece is asked for: `data-link` on the link, so Space on a focused row can find
 * the link it holds and its target.
 */

export interface LinkTarget {
  kind: 'player' | 'team' | 'game'
  id: string
  league: LeagueId
}

export const REST_MS = 150

export interface LinkRest {
  phase: 'rest' | 'leave'
  target: LinkTarget
  element: HTMLElement
}

type Listener = (rest: LinkRest) => void
const listeners = new Set<Listener>()

export function onLinkRest(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const tell = (rest: LinkRest): void => {
  for (const l of listeners) l(rest)
}

export interface LinkRestProps {
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => void
  onPointerLeave: (e: React.PointerEvent<HTMLElement>) => void
  onPointerDown: () => void
  'data-link': string | undefined
}

/** `kind:id:league`, as `data-link` writes a target. */
export const linkData = (t: LinkTarget): string => `${t.kind}:${t.id}:${t.league}`

/** The target `data-link` names; null for anything else. */
export function parseLinkData(value: string | null | undefined): LinkTarget | null {
  const [kind, id, league] = (value ?? '').split(':')
  if ((kind !== 'player' && kind !== 'team' && kind !== 'game') || !id || !league) return null
  return { kind, id, league: league as LeagueId }
}

export function useLinkRest(target: LinkTarget | null): LinkRestProps {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const rested = useRef<LinkRest | null>(null)
  const latest = useRef(target)
  useEffect(() => {
    latest.current = target
  })
  const key = target ? linkData(target) : undefined
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
      timer.current = null
      if (rested.current) tell({ ...rested.current, phase: 'leave' })
      rested.current = null
    },
    [key]
  )
  return useMemo<LinkRestProps>(() => {
    const cancel = (): void => {
      if (timer.current) clearTimeout(timer.current)
      timer.current = null
    }
    return {
      'data-link': key,
      onPointerMove: (e) => {
        // The reader's own move only: touch and a row scrolled under a still pointer never rest.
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
  }, [key])
}

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { spanLabel, spanSeasons, type CompareState } from '@/lib/stats/compare'
import type { StatsScope } from '@/lib/stats/scope'
import {
  clearPicks,
  pickCount,
  pickStep,
  pickWords,
  removePick,
  restorePicks,
  togglePick,
  trayPlace,
  type PickOutcome,
  type PickStep,
  type PickSubject
} from '@/lib/stats/tray'
import type { StatsData } from '@/lib/stats/useStats'
import { pushUndo, useUndoHandler } from '@/lib/undo'
import type { LeagueId } from '@shared/leagues'

/**
 * The Compare tray's state (T1916, D59): the shell holds Compare's picks, and this gives them, with
 * every way of changing them, to the rows, the peek, the headers, the chart and the bar
 * (`components/stats/Tray.tsx`), saying each pick once in a polite line.
 */

export interface Tray {
  state: CompareState
  league: LeagueId
  /** Adds the subject, or takes it out when picked; a refusal is said, never a silent drop. */
  toggle: (s: PickSubject) => PickOutcome
  remove: (id: string, name: string) => void
  clear: () => void
  /** Opens Compare with the picks. */
  open: () => void
  /** The line said for the last pick, and when; empty when there is none. */
  said: { text: string; at: number }
  /** A step of undo for a change made on Compare itself (a slot filled, replaced or emptied). */
  mark: (label: string) => void
}

const TrayContext = createContext<Tray | null>(null)

/** The league's tray; null outside a shell (a screen rendered alone, in a test). */
export const useTray = (): Tray | null => useContext(TrayContext)

export const TrayProvider = TrayContext.Provider

/**
 * The tray's state and actions, held by the shell over Compare's picks. Each change is a step of undo
 * at the league's tray place, which lasts across screens like the picks themselves: an addition with no
 * toast (the tray and the button show it), a removal and a Clear with the toast and its Undo.
 */
export function useTrayState({
  league,
  compare,
  setCompare,
  data,
  scope,
  onOpen
}: {
  league: LeagueId
  compare: CompareState
  setCompare: (update: (c: CompareState) => CompareState) => void
  data: StatsData
  scope: StatsScope
  onOpen: () => void
}): Tray {
  // Read at the moment of a press, so two presses before a render each see the other's pick.
  const latest = useRef(compare)
  useEffect(() => {
    latest.current = compare
  })
  const [said, setSaid] = useState({ text: '', at: 0 })
  const say = (text: string): void => setSaid({ text, at: Date.now() })
  const place = trayPlace(league)

  useUndoHandler(place, (step) => {
    const next = restorePicks(latest.current, step as PickStep)
    latest.current = next
    setCompare(() => next)
  })

  const put = (next: CompareState): void => {
    latest.current = next
    setCompare(() => next)
  }

  const toggle = (s: PickSubject): PickOutcome => {
    const before = latest.current
    const { state: next, outcome } = togglePick(before, s)
    if (outcome === 'added') {
      pushUndo(place, `adding ${s.name} to Compare`, pickStep(before), { kind: 'lasting' })
      put(next)
      // Compare over several seasons reads more than the screen's one: the line says which.
      const span = spanSeasons(next.span, scope, data.seasons)
      say(pickWords('added', s.name, next, s.entity, span.length > 1 ? spanLabel(span) : null))
    } else if (outcome === 'removed') {
      const words = pickWords('removed', s.name, next)
      pushUndo(place, `removing ${s.name} from Compare`, pickStep(before), {
        kind: 'lasting',
        toast: words
      })
      put(next)
    } else say(pickWords(outcome, s.name, before, s.entity))
    return outcome
  }
  const remove = (id: string, name: string): void => {
    const before = latest.current
    if (!before.slots.includes(id)) return
    pushUndo(place, `removing ${name} from Compare`, pickStep(before), {
      kind: 'lasting',
      toast: pickWords('removed', name, before)
    })
    put(removePick(before, id))
  }
  const clear = (): void => {
    const before = latest.current
    if (pickCount(before) === 0) return
    pushUndo(place, 'clearing Compare', pickStep(before), {
      kind: 'lasting',
      toast: pickWords('cleared', '', before)
    })
    put(clearPicks(before))
  }
  const mark = (label: string): void => {
    pushUndo(place, label, pickStep(latest.current), { kind: 'lasting' })
  }
  return { state: compare, league, toggle, remove, clear, open: onOpen, said, mark }
}

/** The tray's height when shown: the screens above it give up this much, nothing is laid over. */
export const TRAY_PX = 52

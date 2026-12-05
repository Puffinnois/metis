import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { notePick } from '@/lib/motion'
import { noPicks, spanLabel, spanSeasons, type CompareState, type Slots } from '@/lib/stats/compare'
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
  /**
   * The bar's note for the last change of the tray, and when; `live` when a screen reader should hear
   * it (a pick, a refusal), not for a removal or a Clear, whose toast says it. `n` counts the lines, so
   * a line said twice in a row is heard twice.
   */
  said: Said
  /**
   * A step of undo for a change made on Compare itself (a slot filled, replaced or emptied), with the
   * names of the subjects it puts in the tray, for while their records load.
   */
  mark: (label: string, toast?: string, names?: Names) => void
  /** The leaders Compare shows as its example, while it shows them; null elsewhere. */
  setExample: (example: Example | null) => void
  /** The name a pick was made with, for while its record loads. */
  nameOf: (id: string) => string | null
  /**
   * The row the latest addition was made on, taken once: the first pick keeps it in view. Null after
   * a removal, a Clear or an undo, and for a pick made off a row.
   */
  takeRow: () => HTMLElement | null
}

/** Compare's example: the leaders it shows while the reader has no picks of their own. */
export interface Example {
  entity: CompareState['entity']
  slots: Slots
  /** Each leader's name, as Compare shows it. */
  names: Names
}

/** Names by id. */
export type Names = Readonly<Record<string, string>>

export interface Said {
  text: string
  at: number
  n: number
  live: boolean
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
  const [said, setSaid] = useState<Said>({ text: '', at: 0, n: 0, live: false })
  const say = (text: string, live = true): void =>
    setSaid((s) => ({ text, at: Date.now(), n: s.n + 1, live }))
  // Each step holds the whole tray as it was, so they are `ordered`: taken back newest first.
  const place = trayPlace(league)
  // The leaders on Compare's screen while they show (Compare sets them), and the names picks were made
  // with: neither is state of the screens, so refs.
  const example = useRef<Example | null>(null)
  const names = useRef(new Map<string, string>())
  const madeOn = useRef<HTMLElement | null>(null)

  useUndoHandler(place, (step) => {
    const next = restorePicks(latest.current, step as PickStep)
    latest.current = next
    setCompare(() => next)
    madeOn.current = null
    // The note goes with what it said: an undone change leaves none.
    say('', false)
  })

  const put = (next: CompareState): void => {
    latest.current = next
    setCompare(() => next)
  }

  const toggle = (s: PickSubject): PickOutcome => {
    const before = latest.current
    names.current.set(s.id, s.name)
    madeOn.current = null
    // An act on one of Compare's example leaders makes the three on screen the reader's picks, the
    // pressed one among them (the manager's ruling 1a), as the slot cards' own search and remove do.
    const shown = example.current
    if (
      shown &&
      before.autofill &&
      noPicks(before.slots) &&
      shown.entity === s.entity &&
      shown.slots.includes(s.id)
    ) {
      remember(shown.names)
      const next: CompareState = {
        ...before,
        entity: shown.entity,
        slots: shown.slots,
        autofill: false
      }
      pushUndo(place, 'keeping the leaders in Compare', pickStep(before), {
        kind: 'lasting',
        ordered: true
      })
      madeOn.current = s.on ?? null
      // A pick: what may bring the tray in rising (an undo bringing picks back does not).
      notePick()
      put(next)
      say(pickWords('added', s.name, next, s.entity))
      return 'added'
    }
    const { state: next, outcome } = togglePick(before, s)
    if (outcome === 'added') {
      pushUndo(place, `adding ${s.name} to Compare`, pickStep(before), {
        kind: 'lasting',
        ordered: true
      })
      madeOn.current = s.on ?? null
      // A pick: what may bring the tray in rising (an undo bringing picks back does not).
      notePick()
      put(next)
      // Compare over several seasons reads more than the screen's one: the line says which.
      const span = spanSeasons(next.span, scope, data.seasons)
      say(pickWords('added', s.name, next, s.entity, span.length > 1 ? spanLabel(span) : null))
    } else if (outcome === 'removed') {
      const words = pickWords('removed', s.name, next)
      pushUndo(place, `removing ${s.name} from Compare`, pickStep(before), {
        kind: 'lasting',
        ordered: true,
        toast: words
      })
      put(next)
      say(words, false)
    } else say(pickWords(outcome, s.name, before, s.entity))
    return outcome
  }
  const remove = (id: string, name: string): void => {
    const before = latest.current
    if (!before.slots.includes(id)) return
    madeOn.current = null
    pushUndo(place, `removing ${name} from Compare`, pickStep(before), {
      kind: 'lasting',
      ordered: true,
      toast: pickWords('removed', name, before)
    })
    put(removePick(before, id))
    say(pickWords('removed', name, before), false)
  }
  const clear = (): void => {
    const before = latest.current
    if (pickCount(before) === 0) return
    madeOn.current = null
    pushUndo(place, 'clearing Compare', pickStep(before), {
      kind: 'lasting',
      ordered: true,
      toast: pickWords('cleared', '', before)
    })
    put(clearPicks(before))
    say(pickWords('cleared', '', before), false)
  }
  const remember = (given: Names | undefined): void => {
    for (const [id, name] of Object.entries(given ?? {})) names.current.set(id, name)
  }
  const mark = (label: string, toast?: string, given?: Names): void => {
    remember(given)
    pushUndo(place, label, pickStep(latest.current), {
      kind: 'lasting',
      ordered: true,
      ...(toast ? { toast } : {})
    })
  }
  // Stable, since they only read or write a ref: Compare sets its example from an effect.
  const setExample = useCallback((shown: Example | null): void => {
    example.current = shown
  }, [])
  const nameOf = useCallback((id: string): string | null => names.current.get(id) ?? null, [])
  const takeRow = useCallback((): HTMLElement | null => {
    const row = madeOn.current
    madeOn.current = null
    return row
  }, [])
  return {
    state: compare,
    league,
    toggle,
    remove,
    clear,
    open: onOpen,
    said,
    mark,
    setExample,
    nameOf,
    takeRow
  }
}

/** The tray's height when shown: the screens above it give up this much, nothing is laid over. */
export const TRAY_PX = 52

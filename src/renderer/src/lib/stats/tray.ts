import type { Entity } from '@shared/stats/types'
import { UndoRefused } from '@/lib/undo'
import { NO_SLOTS, noPicks, type CompareState, type Slots } from './compare'
import type { Favourites } from './favourites'

/**
 * The Compare tray (T1916): Compare's own picks, shown on every screen of the league. There is no list
 * of its own: a pick is a slot of `CompareState`, so the tray, the peek's button, a row's pick, the
 * chart's Shift-click and Compare's slot cards all read and change the same three places. A pick never
 * replaces another: a subject of the other kind, or one more than the slots hold, is refused with the
 * reason and the way round it.
 */

/** A player or team that can be picked, with the name the words use. */
export interface PickSubject {
  entity: Entity
  id: string
  name: string
  /**
   * The row (or a name on it) the pick was made on: a row's pick button, C on a focused row or name.
   * The first pick keeps it in view when the tray takes its room; a pick from elsewhere has none.
   */
  on?: HTMLElement | null
}

/** What a pick did: added, taken out, or refused because the tray holds the other kind or is full. */
export type PickOutcome = 'added' | 'removed' | 'other' | 'full'

const count = (slots: Slots): number => slots.filter((s) => s !== null).length

/** How many are picked. */
export const pickCount = (state: CompareState): number => count(state.slots)

/** Whether this subject is picked. */
export const isPicked = (state: CompareState, s: { entity: Entity; id: string }): boolean =>
  state.entity === s.entity && state.slots.includes(s.id)

/**
 * Adds a subject in the first open slot, or says why not. An empty tray takes either kind. A pick
 * starts the reader's own list from that pick alone: Compare's example of the leaders goes.
 */
export function addPick(
  state: CompareState,
  s: { entity: Entity; id: string }
): { state: CompareState; outcome: 'added' | 'in' | 'other' | 'full' } {
  if (isPicked(state, s)) return { state, outcome: 'in' }
  const n = count(state.slots)
  if (state.entity !== s.entity && n > 0) return { state, outcome: 'other' }
  const slots: Slots = state.entity === s.entity ? [...state.slots] : [...NO_SLOTS]
  const open = slots.indexOf(null)
  if (open < 0) return { state, outcome: 'full' }
  slots[open] = s.id
  return { state: { ...state, entity: s.entity, slots, autofill: false }, outcome: 'added' }
}

/** Takes a pick out; its slot is left open, so the others keep their places and colours. */
export function removePick(state: CompareState, id: string): CompareState {
  if (!state.slots.includes(id)) return state
  const slots = state.slots.map((s) => (s === id ? null : s)) as Slots
  // The last pick out brings Compare's example back.
  return { ...state, slots, autofill: noPicks(slots) }
}

/** Every pick taken out, which brings Compare's example back; the kind stays until the next pick. */
export const clearPicks = (state: CompareState): CompareState => ({
  ...state,
  slots: NO_SLOTS,
  autofill: true
})

/** A pick toggled: taken out when picked, else added or refused. */
export function togglePick(
  state: CompareState,
  s: { entity: Entity; id: string }
): { state: CompareState; outcome: PickOutcome } {
  if (isPicked(state, s)) return { state: removePick(state, s.id), outcome: 'removed' }
  const added = addPick(state, s)
  return { state: added.state, outcome: added.outcome === 'in' ? 'added' : added.outcome }
}

const kinds = (e: Entity): string => (e === 'player' ? 'players' : 'teams')

/**
 * The one line said for a pick (polite, once): "Added Nikola Jokić to Compare, 2 of 3", "Removed …",
 * or the refusal's reason with its way round. `span` names the seasons Compare reads when they are more
 * than the screen's one, since its figures then differ from the ones beside the name.
 */
export function pickWords(
  outcome: PickOutcome | 'cleared',
  name: string,
  state: CompareState,
  subject?: Entity,
  span?: string | null
): string {
  const max = state.slots.length
  const n = count(state.slots)
  switch (outcome) {
    case 'added':
      return `Added ${name} to Compare, ${n} of ${max}${span ? ` · over ${span}` : ''}`
    case 'removed':
      return `Removed ${name} from Compare`
    case 'cleared':
      return 'Cleared Compare'
    case 'other':
      return `Compare holds ${kinds(state.entity)}. Clear the tray to compare ${kinds(subject ?? (state.entity === 'player' ? 'team' : 'player'))}`
    case 'full':
      return `Compare is full, ${max} of ${max}. Remove one to add ${name}`
  }
}

/** Short words for a refused pick's button title, without the name. */
export function refusalWords(state: CompareState, outcome: 'other' | 'full'): string {
  return outcome === 'other'
    ? `Compare holds ${kinds(state.entity)}: clear the tray first`
    : `Compare is full: remove a pick first`
}

/** What an undo of a pick puts back: the picks and their kind as they were. */
export interface PickStep {
  entity: Entity
  slots: Slots
  autofill: boolean
}

export const pickStep = (state: CompareState): PickStep => ({
  entity: state.entity,
  slots: state.slots,
  autofill: state.autofill
})

export const restorePicks = (state: CompareState, step: PickStep): CompareState => ({
  ...state,
  entity: step.entity,
  slots: step.slots,
  autofill: step.autofill
})

/** The undo place of the league's picks: kept with the league, not with a screen. */
export const trayPlace = (league: string): string => `tray|${league}`
/** The undo place of the league's stars. */
export const starsPlace = (league: string): string => `stars|${league}`

/** A star set or taken off, for undo to put back as it was before the press. */
export interface StarStep {
  kind: Entity
  id: string
  name: string
  /** Whether it was a favourite before. */
  on: boolean
}

/**
 * Puts a star back as it was before its step, through the same toggle a press uses, so the home keeps
 * its rule for a card (T1912). Nothing to put back (changed since, or a write that failed) is refused,
 * never "Undone"; a write that fails throws, so undo keeps the step once and drops it on a second
 * failure (T1915's rule).
 */
export async function undoStar(
  favourites: Pick<Favourites, 'isFavourite' | 'toggle'>,
  s: StarStep
): Promise<void> {
  if (favourites.isFavourite(s.kind, s.id) === s.on)
    throw new UndoRefused(`${s.name} is already ${s.on ? 'starred' : 'without a star'}`)
  if ((await favourites.toggle(s.kind, s.id, s.name)) === 'failed')
    throw new Error('it was not saved')
}

/** The words of a star's step, its toast for one taken off, and what is said when the write fails. */
export function starWords(
  name: string,
  on: boolean
): { label: string; toast?: string; failed: string } {
  return on
    ? {
        label: `taking the star off ${name}`,
        toast: `Took the star off ${name}`,
        failed: `Could not take the star off ${name}: it was not saved`
      }
    : { label: `starring ${name}`, failed: `Could not star ${name}: it was not saved` }
}

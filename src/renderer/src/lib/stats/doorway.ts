import { createContext, useContext } from 'react'
import { glossaryEntry } from './glossary'
import { trendable } from './trends'
import type { BoardMode, Entity, MetricInfo } from '@shared/stats/types'

/*
 * Every statistic is a doorway (T1910, card 5 of "Interface: proposals"): a statistic's name opens a
 * card with the ways onward. The board sorted by it, a chart of it against another, this player's or
 * team's trend of it, and its Glossary entry. Each door is a key inside the card, as drawn.
 */

export type DoorKey = 'L' | 'C' | 'T' | 'G'

export interface Door {
  key: DoorKey
  label: string
}

/** Whose page the statistic was opened from: their trend is a door. */
export interface DoorSubject {
  entity: Entity
  id: string
  name: string
}

/** Endings that are no surname: "Jaren Jackson Jr." is Jackson. */
const SUFFIX = new Set(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv', 'v'])

/**
 * The name a door calls a player or team by: a player's surname ("Jokić", "Gilgeous-Alexander",
 * "Jackson" for Jaren Jackson Jr.), a team's whole name.
 */
export function shortName(subject: DoorSubject): string {
  if (subject.entity === 'team') return subject.name
  const words = subject.name.trim().split(/\s+/)
  while (words.length > 1 && SUFFIX.has(words[words.length - 1].toLowerCase())) words.pop()
  return words[words.length - 1] ?? subject.name
}

/** "Jokić’s", and "Williams’" for a name that ends in s. */
export const possessive = (name: string): string => (/s$/i.test(name) ? `${name}’` : `${name}’s`)

/**
 * The doors a statistic opens, in the card's order. The trend is offered only from a page of the
 * statistic's own kind (a player's statistic on a player's page), and only for a statistic the trend
 * screen charts: one read by season, not one season's state (a projection), which it would replace by
 * its default without a word. The Glossary only where it has the statistic's entry for the door to
 * land on. A statistic the league does not have opens its Glossary entry alone, where its reason is
 * written; with no entry it opens nothing, and its name is no doorway.
 */
export function doorsFor(
  info: MetricInfo,
  subject: DoorSubject | null,
  boardWords = 'Leaderboard by'
): Door[] {
  const glossary: Door[] = glossaryEntry(info) ? [{ key: 'G', label: 'In the Glossary' }] : []
  if (info.unavailable) return glossary
  const doors: Door[] = [
    { key: 'L', label: `${boardWords} ${info.short}` },
    { key: 'C', label: `Chart ${info.short} against…` }
  ]
  if (subject && trendable(info, subject.entity)) {
    doors.push({ key: 'T', label: `${possessive(shortName(subject))} ${info.short} by season` })
  }
  return [...doors, ...glossary]
}

/** The door a key opens in the card, case aside; null for a key that opens none. */
export function doorOfKey(doors: readonly Door[], key: string): Door | null {
  if (key.length !== 1) return null
  return doors.find((d) => d.key === key.toUpperCase()) ?? null
}

export interface DoorActions {
  /** The board sorted by the statistic, best first, in the mode given (per game where none is). */
  onBoard: (metric: string, mode?: BoardMode) => void
  onChart: (metric: string) => void
  onTrend: (subject: DoorSubject, metric: string) => void
  onGlossary: (metric: string) => void
  /**
   * How the L door reads where it acts on the board on show rather than opening one ("Sort this board
   * by"): on a board's own column heads (T1910). Absent: "Leaderboard by".
   */
  boardWords?: string
  /**
   * The mode on show where the statistic is (the home's Totals switch, a page's own): the board the L
   * door opens reads in it. Absent: per game.
   */
  boardMode?: BoardMode
}

const DoorContext = createContext<DoorActions | null>(null)

/** The shell's doors, for every statistic's card under it. */
export const DoorProvider = DoorContext.Provider

export const useDoors = (): DoorActions | null => useContext(DoorContext)

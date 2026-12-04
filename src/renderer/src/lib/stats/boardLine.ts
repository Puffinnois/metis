import { modeWords, tabOf } from '@/lib/stats/leaderboard'
import { seasonLabel } from '@/lib/stats/league'
import { rangeLabel, typeLabel, type StatsScope } from '@/lib/stats/scope'
import { isComplete } from '@/lib/stats/filters'
import { MOMENTS } from '@/lib/stats/splits'
import type { LeaderboardBoard, StatsFilter } from '@shared/stats/types'

/**
 * The full leaderboard read as one line (D59, T1915): who, in what, when, how counted, where. These are
 * the line's words, and the words that name a change for undo; the controls are the board's as before.
 */

/** What the screen can name: a metric, a category, a preset, a team, a condition. */
export interface BoardWords {
  metric: (id: string) => string
  category: (id: string) => string
  /** A preset of the board's category, by key; null when the category has none of that key. */
  view: (key: string) => string | null
  team: (id: string) => string
  filter: (f: StatsFilter) => string
}

const onOff = (on: boolean | undefined): string => (on ? 'on' : 'off')

const MONTHS = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) /

/**
 * A label set in a sentence: its first letter lowered when it is a common word ("Whole season" →
 * "whole season"), kept when the label holds a name ("Jan 5 – Feb 1", "NCAA tournament", "NBA Cup
 * final", "Commissioner's Cup final"): any capital past the first letter, or a month, keeps it.
 */
export function inSentence(label: string): string {
  if (MONTHS.test(label) || /[A-Z]/.test(label.slice(1))) return label
  return label.charAt(0).toLowerCase() + label.slice(1)
}

/** "Guards", "Guards on BOS", "Opponents", with "favourites" when only they show. */
export function whoWords(
  board: LeaderboardBoard,
  words: Pick<BoardWords, 'team'>,
  sideLabel?: string
): string {
  const tab = tabOf(board.entity, board.tab)
  const who = sideLabel ?? tab.label
  const team = board.entity === 'player' && board.team ? ` on ${words.team(board.team)}` : ''
  return `${who}${team}${board.favourites ? ', favourites' : ''}`
}

/** "Overview", "Shooting › Threes", with "your columns" once the columns are the reader's own. */
export function whatWords(category: string, view: string | null, custom: boolean): string {
  const base = view && view !== category ? `${category} › ${view}` : category
  return custom ? `${base}, your columns` : base
}

/** The season type and range, and the moment when one is chosen: "Regular season, whole season". */
export function whenWords(scope: StatsScope, board: LeaderboardBoard): string {
  const moment = board.split ? MOMENTS.find((m) => m.value === board.split)?.label : null
  const range = rangeLabel(scope, board.entity)
  return [typeLabel(scope.seasonType), inSentence(range), moment ? inSentence(moment) : null]
    .filter(Boolean)
    .join(', ')
}

/** How the rows are counted beyond the mode: "qualified, shrunk, z-scores"; "every row" for none. */
export function countWords(board: LeaderboardBoard, qualifier: boolean): string {
  const parts = [
    qualifier && board.qualifiedOnly ? 'qualified' : null,
    board.shrunk ? 'shrunk' : null,
    board.zScores ? 'z-scores' : null
  ].filter((p): p is string => p !== null)
  return parts.length ? parts.join(', ') : qualifier ? 'every row' : 'as published'
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/**
 * Two boards show the same: every setting compared, an absent optional one read as its default, so a
 * view saved by an older build (no z-scores, no category) is not "changed" just by being opened.
 */
export function sameBoard(a: LeaderboardBoard, b: LeaderboardBoard): boolean {
  const norm = (x: LeaderboardBoard): unknown[] => [
    x.entity,
    x.tab,
    x.columns,
    x.sort.by,
    x.sort.dir,
    x.mode,
    x.qualifiedOnly,
    x.shrunk ?? false,
    x.zScores ?? false,
    x.team ?? null,
    x.split ?? null,
    x.favourites ?? false,
    x.category ?? '',
    x.category ? (x.view ?? '') : '',
    x.filters ?? []
  ]
  return same(norm(a), norm(b))
}

/** A board and the scope it is read in: what a question to the engine is made of. */
export interface Asked {
  board: LeaderboardBoard
  /** Left out where only the board changes. */
  scope?: StatsScope
}

/**
 * Two boards ask the engine the same question (T1909): the same rows in the same order. The columns
 * shown (and the category's preset, which only picks columns) are not part of it, nor a condition not
 * yet finished, which the engine is not sent; an absent optional setting is read as its default, as in
 * `sameBoard`. A new question puts the reader at the top of the board; the same one keeps the place.
 */
export function sameQuestion(a: Asked, b: Asked): boolean {
  const norm = (x: Asked): unknown[] => [
    x.board.entity,
    x.board.tab,
    x.board.sort.by,
    x.board.sort.dir,
    x.board.mode,
    x.board.qualifiedOnly,
    x.board.shrunk ?? false,
    x.board.zScores ?? false,
    x.board.team ?? null,
    x.board.split ?? null,
    x.board.favourites ?? false,
    x.board.category ?? '',
    (x.board.filters ?? []).filter(isComplete),
    x.scope ?? null
  ]
  return same(norm(a), norm(b))
}

/** The words for a change of conditions: one added, one removed, or one changed. */
function filterChange(
  before: readonly StatsFilter[],
  after: readonly StatsFilter[],
  words: BoardWords
): string {
  if (after.length > before.length) {
    const added = after.find((f) => !before.some((g) => same(f, g))) ?? after.at(-1)!
    return `the filter ${words.filter(added)}`
  }
  if (after.length < before.length) {
    const gone = before.filter((f) => !after.some((g) => same(f, g)))
    return gone.length === 1
      ? `removing the filter ${words.filter(gone[0])}`
      : `removing ${before.length - after.length} filters`
  }
  const changed = after.find((f, i) => !same(f, before[i]))
  return changed ? `the filter ${words.filter(changed)}` : 'the filters'
}

/**
 * The words naming a change of the board, for the undo toast ("Undone: the sort by Points"). A change
 * of several settings at once (a category brings its columns and sort) is named by the one the reader
 * chose, the first in this order.
 */
export function boardChange(
  before: LeaderboardBoard,
  after: LeaderboardBoard,
  words: BoardWords
): string {
  if ((before.category ?? '') !== (after.category ?? '')) {
    return `the category ${after.category ? words.category(after.category) : 'Overview'}`
  }
  if (before.tab !== after.tab) {
    const label = tabOf(after.entity, after.tab).label
    return after.entity === 'player' ? `the position ${label}` : `the side ${label}`
  }
  if ((before.view ?? '') !== (after.view ?? '') && after.view) {
    return `the preset ${words.view(after.view) ?? after.view}`
  }
  if (!same(before.columns, after.columns)) return 'the columns'
  if (before.sort.by !== after.sort.by || before.sort.dir !== after.sort.dir) {
    const by = after.sort.by === 'name' ? 'name' : words.metric(after.sort.by)
    return before.sort.by === after.sort.by ? `the sort order of ${by}` : `the sort by ${by}`
  }
  if (before.mode !== after.mode) return `the switch to ${modeWords(after.mode)}`
  if ((before.split ?? null) !== (after.split ?? null)) {
    const moment = MOMENTS.find((m) => m.value === (after.split ?? ''))?.label ?? 'Whole game'
    return `the moment ${inSentence(moment)}`
  }
  if (before.qualifiedOnly !== after.qualifiedOnly) {
    return `Qualified only ${onOff(after.qualifiedOnly)}`
  }
  if ((before.shrunk ?? false) !== (after.shrunk ?? false)) {
    return `Shrunk rates ${onOff(after.shrunk)}`
  }
  if ((before.zScores ?? false) !== (after.zScores ?? false)) {
    return `Z-scores ${onOff(after.zScores)}`
  }
  if ((before.favourites ?? false) !== (after.favourites ?? false)) {
    return `Favourites only ${onOff(after.favourites)}`
  }
  if ((before.team ?? null) !== (after.team ?? null)) {
    return after.team ? `the team ${words.team(after.team)}` : 'all teams'
  }
  if (!same(before.filters ?? [], after.filters ?? [])) {
    return filterChange(before.filters ?? [], after.filters ?? [], words)
  }
  return 'the board'
}

/** The words naming a change of scope: "the season 2024-25", "the range last 10 games". */
export function scopeChange(before: StatsScope, after: StatsScope, entity = 'player'): string {
  if (before.season !== after.season) return `the season ${seasonLabel(after.season)}`
  if (before.seasonType !== after.seasonType) {
    return `the season type ${inSentence(typeLabel(after.seasonType))}`
  }
  return `the range ${inSentence(rangeLabel(after, entity === 'team' ? 'team' : 'player'))}`
}

/**
 * The setting a change of the board is to, when changes of it come in a run as a value is typed: one
 * condition (added, then its value typed, is one setting). Undefined for every other change, which is
 * a step of its own however quickly it follows the last.
 */
export function boardChangeKey(
  before: LeaderboardBoard,
  after: LeaderboardBoard
): string | undefined {
  const was = before.filters ?? []
  const now = after.filters ?? []
  if (!same({ ...before, filters: [] }, { ...after, filters: [] })) return undefined
  // A condition added at the end, or one changed in place.
  if (now.length === was.length + 1 && was.every((f, i) => same(f, now[i]))) {
    return `filter:${now.length - 1}`
  }
  if (now.length !== was.length) return undefined
  const changed = now.flatMap((f, i) => (same(f, was[i]) ? [] : [i]))
  return changed.length === 1 &&
    now[changed[0]].attribute === was[changed[0]].attribute &&
    now[changed[0]].metric === was[changed[0]].metric
    ? `filter:${changed[0]}`
    : undefined
}

/**
 * The same for the scope: one end of a range, or its count, typed or stepped. Each field is its own
 * setting, so a start date then an end date are two steps, however quickly the second follows.
 */
export function scopeChangeKey(before: StatsScope, after: StatsScope): string | undefined {
  if (before.season !== after.season || before.seasonType !== after.seasonType) return undefined
  const was = before.range as Record<string, unknown>
  const now = after.range as Record<string, unknown>
  if (was.kind !== now.kind || now.kind === 'season') return undefined
  const changed = Object.keys(now).filter((k) => now[k] !== was[k])
  return changed.length === 1 ? `range:${changed[0]}` : undefined
}

/** A change that loses something says so in the toast, with Undo: a condition removed. */
export function removalToast(label: string): string | undefined {
  return label.startsWith('removing ') ? `Removed ${label.slice('removing '.length)}` : undefined
}

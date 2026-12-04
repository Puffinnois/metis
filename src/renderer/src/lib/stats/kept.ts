import type { LeagueId } from '@shared/leagues'

/**
 * What the screens have read, kept in the renderer so a page opened again shows at once and reads
 * nothing (D58: what was read is kept for the way back; T1909). One store for every screen: the query
 * hooks, the reads of useStats.ts, the favourites' sections and the read-ahead all go through it.
 *
 * The rule:
 * - Per league, under the build time of its tables (`status.builtAt`). A new build time drops all
 *   the league kept: the numbers may have changed. Nothing is kept under another build time than the
 *   league's latest, so a read that was asked before a refresh and answers after it is not kept.
 * - Nothing is kept without a build time (no tables yet) and no failure is kept: both are read again.
 * - Bounded: at most `KEEP_ENTRIES` answers and about `KEEP_BYTES` in all leagues together, the least
 *   recently used dropped first. Sizes are estimates (see `sizeOf`), not the heap's own count.
 * - A read already under way for the same answer is joined, never started twice, so a page read ahead
 *   and then opened waits only for what was left of that read.
 */

export const KEEP_ENTRIES = 400
export const KEEP_BYTES = 64 * 1024 * 1024

interface Entry {
  value: unknown
  bytes: number
}

interface LeagueStore {
  version: string
  entries: Map<string, Entry>
  pending: Map<string, Promise<unknown>>
}

const leagues = new Map<LeagueId, LeagueStore>()
/** Every kept answer across leagues, least recently used first: `league|key`. */
const order = new Map<string, LeagueId>()
let bytes = 0
/** Reads a screen asked for that are under way: the read-ahead waits while there is one. */
let screenReads = 0
/** Off only in tests that follow what a screen asks the worker for, step by step. */
let keeping = true

const versionOf = (v: string | number | null): string | null => (v === null ? null : String(v))

/**
 * The league's tables were built at `builtAt`: when that is new, everything kept for the league is
 * dropped. The screens' status read says it; a read under a build time not yet heard of says it too.
 */
export function noteBuilt(league: LeagueId, builtAt: string | number | null): void {
  const version = versionOf(builtAt)
  if (version === null) return
  const store = leagues.get(league)
  if (store?.version === version) return
  if (store) drop(league, store)
  leagues.set(league, { version, entries: new Map(), pending: new Map() })
}

function drop(league: LeagueId, store: LeagueStore): void {
  for (const [key, entry] of store.entries) {
    bytes -= entry.bytes
    order.delete(`${league}|${key}`)
  }
  store.entries.clear()
  store.pending.clear()
}

/** The league's store if `version` is its latest build time (adopting it when none was heard of). */
function storeFor(league: LeagueId, version: string | number | null): LeagueStore | null {
  const v = versionOf(version)
  if (v === null || !keeping) return null
  if (!leagues.has(league)) noteBuilt(league, v)
  const store = leagues.get(league)!
  return store.version === v ? store : null
}

/** What is kept for `key`, or undefined. Pure: safe to call while rendering. */
export function peekKept<T>(
  league: LeagueId,
  version: string | number | null,
  key: string
): T | undefined {
  const v = versionOf(version)
  const store = v === null ? undefined : leagues.get(league)
  if (!store || store.version !== v) return undefined
  return store.entries.get(key)?.value as T | undefined
}

/** Keeps `value` for `key`, if `version` is still the league's latest build time. */
export function keepValue(
  league: LeagueId,
  version: string | number | null,
  key: string,
  value: unknown
): void {
  const store = storeFor(league, version)
  if (!store) return
  const id = `${league}|${key}`
  const old = store.entries.get(key)
  if (old) bytes -= old.bytes
  const entry = { value, bytes: sizeOf(value) }
  store.entries.set(key, entry)
  bytes += entry.bytes
  order.delete(id)
  order.set(id, league)
  while (order.size > KEEP_ENTRIES || (bytes > KEEP_BYTES && order.size > 1)) {
    const [oldest, from] = order.entries().next().value!
    order.delete(oldest)
    const s = leagues.get(from)
    const k = oldest.slice(from.length + 1)
    const e = s?.entries.get(k)
    if (s && e) {
      bytes -= e.bytes
      s.entries.delete(k)
    }
  }
}

/** Marks `key` as just used, so it is the last to be dropped. */
export function touchKept(league: LeagueId, key: string): void {
  const id = `${league}|${key}`
  if (!order.has(id)) return
  order.delete(id)
  order.set(id, league)
}

/**
 * The answer for `key`: the one kept, else the read under way for it, else `read` started and its
 * answer kept. Without a build time, `read` runs and nothing is kept. `ahead` marks the read-ahead's
 * own reads, which are not counted as the screen's (`screenReadsUnderWay`).
 */
export function readKept<T>(
  league: LeagueId,
  version: string | number | null,
  key: string,
  read: () => Promise<T>,
  { ahead = false }: { ahead?: boolean } = {}
): Promise<T> {
  const store = storeFor(league, version)
  if (!store) return ahead ? read() : counted(read)
  const entry = store.entries.get(key)
  if (entry) {
    touchKept(league, key)
    return Promise.resolve(entry.value as T)
  }
  const under = store.pending.get(key)
  if (under) return under as Promise<T>
  const started = (ahead ? read() : counted(read)).then(
    (value) => {
      if (store.pending.get(key) === started) store.pending.delete(key)
      if (leagues.get(league) === store) keepValue(league, version, key, value)
      return value
    },
    (err: unknown) => {
      if (store.pending.get(key) === started) store.pending.delete(key)
      throw err
    }
  )
  store.pending.set(key, started)
  return started
}

function counted<T>(read: () => Promise<T>): Promise<T> {
  screenReads++
  return read().finally(() => (screenReads = Math.max(0, screenReads - 1)))
}

/** How many reads a screen asked for are under way. */
export function screenReadsUnderWay(): number {
  return screenReads
}

/** Whether a read for `key` is under way: the read-ahead does not start one twice. */
export function pendingKept(
  league: LeagueId,
  version: string | number | null,
  key: string
): boolean {
  const v = versionOf(version)
  const store = v === null ? undefined : leagues.get(league)
  return !!store && store.version === v && store.pending.has(key)
}

/** How much is kept: for the dev notes and the measures. */
export function keptSize(): {
  entries: number
  bytes: number
  leagues: Record<string, { builtAt: string; entries: number }>
} {
  const each: Record<string, { builtAt: string; entries: number }> = {}
  for (const [id, store] of leagues)
    each[id] = { builtAt: store.version, entries: store.entries.size }
  return { entries: order.size, bytes, leagues: each }
}

/**
 * Puts `keptSize` on the window as `__metisKept`, read-only, for the drives that measure the app
 * (scripts/drive.mjs's eval steps): what is kept, per league and build time, as counts, never the
 * answers. Called only in dev mode, which an unpackaged app (the drives' runs) is in by default.
 */
export function showKeptSize(): void {
  if (typeof window === 'undefined' || '__metisKept' in window) return
  Object.defineProperty(window, '__metisKept', { value: keptSize, configurable: true })
}

/**
 * Keeps nothing until the next `forgetKept`: for a test that follows each query a screen asks, where a
 * step back to an earlier board would be answered from the store and ask nothing.
 */
export function keepNothing(): void {
  forgetKept()
  keeping = false
}

/** Empties the store, and keeps again: for tests. */
export function forgetKept(): void {
  keeping = true
  screenReads = 0
  leagues.clear()
  order.clear()
  bytes = 0
  for (const forget of forgetters) forget()
}

const forgetters = new Set<() => void>()

/** Calls `forget` with every `forgetKept`: what a module holds beside the store goes with it. */
export function onForgetKept(forget: () => void): void {
  forgetters.add(forget)
}

/**
 * An estimate of what a value holds in memory, in bytes: strings at two bytes a character, numbers
 * at eight, a fixed cost per object, array, map and set. A long array is estimated from a sample of
 * its items, so a 1,000-row board costs a few dozen visits, not a walk of every cell.
 */
export function sizeOf(value: unknown, depth = 0): number {
  if (value === null || value === undefined) return 8
  switch (typeof value) {
    case 'string':
      return 16 + value.length * 2
    case 'number':
    case 'boolean':
      return 8
    case 'object':
      break
    default:
      return 16
  }
  if (depth > 6) return 64
  const sampled = (items: unknown[]): number => {
    const n = items.length
    if (n === 0) return 0
    const take = Math.min(n, 24)
    let sum = 0
    for (let i = 0; i < take; i++) sum += sizeOf(items[Math.floor((i * n) / take)], depth + 1)
    return (sum / take) * n
  }
  if (Array.isArray(value)) return 32 + value.length * 8 + sampled(value)
  if (value instanceof Map) return 64 + value.size * 16 + sampled([...value.entries()])
  if (value instanceof Set) return 64 + value.size * 8 + sampled([...value])
  const keys = Object.keys(value)
  let sum = 32 + keys.length * 16
  for (const k of keys) sum += sizeOf((value as Record<string, unknown>)[k], depth + 1)
  return sum
}

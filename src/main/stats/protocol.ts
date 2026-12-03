import type { LeagueId } from '@shared/leagues'
import type { LineupGroup } from '@shared/stats/lineups'
import type {
  GameType,
  StatsAssistRequest,
  StatsMatchupScope,
  StatsOnCourtScope,
  StatsQuery,
  StatsShotRequest
} from '@shared/stats/types'

export type StatsStepStatus = 'ok' | 'error' | 'skipped' | 'running' | 'interrupted'

/** One row of a league's stats file's own `sync_log`. */
export interface StatsLogEntry {
  id: number
  source: string
  startedAt: string
  finishedAt: string | null
  status: StatsStepStatus
  message: string | null
  rowsWritten: number
}

export interface RefreshOptions {
  /** Checks recent seasons and files of all seasons even if tried within the day. */
  force?: boolean
}

export interface StatsSyncResult {
  steps: StatsLogEntry[]
  /** DuckDB invalidated the database, so the refresh stopped; reopening it recovers. */
  fatal?: string
}

/** How far a running refresh has got, in files. */
export interface StatsProgress {
  done: number
  total: number
}

/** What a stats worker is started with: one worker per league, each opening only its own file. */
export interface StatsWorkerInit {
  /** The league the worker answers for; every request it serves is that league's. */
  league: LeagueId
  /** The data folder: the worker opens the league's `statsFile` in it (D36). */
  dataDir: string
  /** Downloads and DuckDB's spill files. */
  tempDir: string
  /** Overrides the default, for scripts measuring another setting. */
  memoryLimit?: string
}

export interface SelfTestResult {
  duckdb: string
  rows: number
  /** A Parquet round trip: the sources publish Parquet. */
  parquet: boolean
  /** `read_json`. */
  json: boolean
  /** ICU time zones: tip-off times are published in Eastern time. */
  icu: boolean
  /** The engine answers a query: the catalogue, the compiler and DuckDB's window functions. */
  query: boolean
}

/**
 * Requests to the worker. `selfTest`, `refresh` and `close` run one after another; reads run at once.
 * `read` runs one SQL statement, for `scripts/` measuring a real load: the app itself does not expose
 * it, and the worker stays the only thread that opens the file.
 */
export type StatsRequest =
  | { id: number; kind: 'selfTest' }
  | { id: number; kind: 'close' }
  | { id: number; kind: 'refresh'; options: RefreshOptions }
  | { id: number; kind: 'status' }
  | { id: number; kind: 'data' }
  | { id: number; kind: 'pause' }
  | { id: number; kind: 'resume' }
  | { id: number; kind: 'read'; sql: string }
  | { id: number; kind: 'query'; query: StatsQuery }
  | { id: number; kind: 'catalogue' }
  | { id: number; kind: 'seasons' }
  | { id: number; kind: 'player'; player: string }
  | { id: number; kind: 'playerIndex' }
  | { id: number; kind: 'games'; season: number }
  | { id: number; kind: 'game'; game: string }
  | { id: number; kind: 'standings'; season: number }
  | { id: number; kind: 'matchups'; player: string; season: number; scope?: StatsMatchupScope }
  | { id: number; kind: 'gameMatchups'; game: string }
  | { id: number; kind: 'officialsSeason'; season: number; gameTypes: GameType[] }
  | { id: number; kind: 'officialCareer'; official: string; gameTypes: GameType[] }
  | {
      id: number
      kind: 'onCourtUnits'
      team: string
      season: number
      scope: StatsOnCourtScope
      size: number
    }
  | {
      id: number
      kind: 'withOrWithout'
      player: string
      teammate: string | null
      season: number
      scope: StatsOnCourtScope
    }
  | { id: number; kind: 'profile'; player: string }
  | {
      id: number
      kind: 'lineups'
      team: string
      season: number
      gameType: string
      group: LineupGroup
      size: number
    }
  | { id: number; kind: 'availability'; players: string[] }
  | { id: number; kind: 'ratingHistory'; player: string }
  | { id: number; kind: 'playerGames'; player: string }
  | { id: number; kind: 'gameListings'; games: string[]; players: string[] }
  | { id: number; kind: 'attributeValues'; attribute: string; seasons: number[] }
  | { id: number; kind: 'coaches'; team: string; season: number }
  /** Logo or headshot addresses for the image cache in the main process (D57). */
  | { id: number; kind: 'pictureAddresses'; picture: 'team' | 'player'; ids: string[] | null }
  | { id: number; kind: 'shots'; request: StatsShotRequest }
  | { id: number; kind: 'assists'; request: StatsAssistRequest }
  | { id: number; kind: 'gameFlow'; game: string }
  /** The league's side of its pair, as Parquet in `dir` for the links worker (D47). */
  | { id: number; kind: 'linkSide'; dir: string; tag: string }
  /** Metis's own season lines of the linked players named, as Parquet in `dir`. */
  | { id: number; kind: 'linkLines'; ids: number[]; dir: string; tag: string }
  /**
   * The main process grants the turn the worker asked for (`ask`) at a heavy step (`turns.ts`). Not a
   * request in the queue: the refresh waiting for it is the queue's running write.
   */
  | { id: number; kind: 'turn'; ask: number }

/**
 * The kinds that run at once, each on its own connection, instead of in turn. A pause cannot wait
 * behind the load it means to stop.
 */
export const AT_ONCE_REQUESTS: ReadonlySet<StatsRequest['kind']> = new Set([
  'status',
  'data',
  'pause',
  'resume',
  'read',
  'query',
  'catalogue',
  'seasons',
  'player',
  'playerIndex',
  'games',
  'game',
  'standings',
  'matchups',
  'gameMatchups',
  'officialsSeason',
  'officialCareer',
  'onCourtUnits',
  'withOrWithout',
  'profile',
  'lineups',
  'availability',
  'ratingHistory',
  'playerGames',
  'gameListings',
  'attributeValues',
  'coaches',
  'pictureAddresses',
  'shots',
  'assists',
  'gameFlow',
  'linkSide',
  'linkLines'
])

export type StatsReply =
  | { kind: 'reply'; id: number; ok: true; result: unknown }
  | { kind: 'reply'; id: number; ok: false; error: string }
  | { kind: 'step'; entry: StatsLogEntry }
  /** The database could not be opened; the worker exits after sending it. */
  | { kind: 'fatal'; error: string }
  /**
   * A heavy step's turn (`turns.ts`): `take` asks for one, numbered by `ask`, and the main process
   * answers with a `turn` request of the same number once granted; `take: false` gives it back, or
   * gives up waiting for it.
   */
  | { kind: 'turn'; take: boolean; ask: number }

/** A heavy step's turn as a refresh uses it: false when the refresh stopped while it waited. */
export interface StepTurn {
  take(): Promise<boolean>
  give(): void
}

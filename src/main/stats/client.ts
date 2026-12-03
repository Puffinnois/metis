import { join } from 'node:path'
import type { LineupGroup } from '@shared/stats/lineups'
import { Worker } from 'node:worker_threads'
import type {
  StatsAssistRequest,
  StatsAssistNetwork,
  StatsGameFlow,
  StatsShotRequest,
  StatsShotChart,
  MetricInfo,
  StatsDataReport,
  StatsGame,
  StatsGameDetail,
  StatsLineups,
  StatsMatchups,
  StatsMatchupScope,
  StatsGameMatchups,
  StatsOfficialCareer,
  StatsOnCourtScope,
  StatsOnCourtUnits,
  StatsWithOrWithout,
  StatsOfficialsSeason,
  GameType,
  StatsProfile,
  RatingHistory,
  StatsAvailability,
  StatsGameListing,
  StatsAttributeValue,
  StatsCoach,
  StatsPictureAddress,
  StatsIndexedPlayer,
  StatsPlayerGames,
  StatsPlayerInfo,
  StatsQuery,
  StatsResult,
  StatsSeason,
  StatsStanding,
  StatsStatus
} from '@shared/stats/types'
import type {
  RefreshOptions,
  SelfTestResult,
  StatsLogEntry,
  StatsReply,
  StatsRequest,
  StatsSyncResult,
  StatsWorkerInit
} from './protocol'
import type { LinkLinesFiles, LinkSideFiles } from './links/protocol'
import { ANY_TIME, type LeagueTurn } from './turns'

/** The main process's handle on the stats worker. */
export interface StatsClient {
  refresh(options?: RefreshOptions): Promise<StatsSyncResult>
  selfTest(): Promise<SelfTestResult>
  status(): Promise<StatsStatus>
  data(): Promise<StatsDataReport>
  pause(): Promise<void>
  resume(): Promise<void>
  query(query: StatsQuery): Promise<StatsResult>
  catalogue(): Promise<MetricInfo[]>
  seasons(): Promise<StatsSeason[]>
  player(id: string): Promise<StatsPlayerInfo | null>
  playerIndex(): Promise<StatsIndexedPlayer[]>
  games(season: number): Promise<StatsGame[]>
  game(id: string): Promise<StatsGameDetail | null>
  standings(season: number): Promise<StatsStanding[]>
  matchups(player: string, season: number, scope?: StatsMatchupScope): Promise<StatsMatchups>
  gameMatchups(game: string): Promise<StatsGameMatchups>
  officialsSeason(season: number, gameTypes: GameType[]): Promise<StatsOfficialsSeason>
  officialCareer(official: string, gameTypes: GameType[]): Promise<StatsOfficialCareer | null>
  onCourtUnits(
    team: string,
    season: number,
    scope: StatsOnCourtScope,
    size: number
  ): Promise<StatsOnCourtUnits>
  withOrWithout(
    player: string,
    teammate: string | null,
    season: number,
    scope: StatsOnCourtScope
  ): Promise<StatsWithOrWithout>
  lineups(
    team: string,
    season: number,
    gameType: string,
    group: LineupGroup,
    size: number
  ): Promise<StatsLineups>
  profile(player: string): Promise<StatsProfile>
  availability(players: string[]): Promise<StatsAvailability[]>
  /** A player's ratings over time, each series named with its maker (Plan T1704). */
  ratingHistory(player: string): Promise<RatingHistory>
  playerGames(player: string): Promise<StatsPlayerGames>
  gameListings(games: string[], players: string[]): Promise<StatsGameListing[]>
  attributeValues(attribute: string, seasons: number[]): Promise<StatsAttributeValue[]>
  coaches(team: string, season: number): Promise<StatsCoach[]>
  /** Logo or headshot addresses from ESPN's tables (D57); null ids: every team of the latest season. */
  pictureAddresses(picture: 'team' | 'player', ids: string[] | null): Promise<StatsPictureAddress[]>
  shots(request: StatsShotRequest): Promise<StatsShotChart>
  assists(request: StatsAssistRequest): Promise<StatsAssistNetwork>
  gameFlow(game: string): Promise<StatsGameFlow>
  /** The league's side of its pair, written as Parquet for the links worker; null when it has none. */
  linkSide(dir: string, tag: string): Promise<LinkSideFiles | null>
  /** Metis's own season lines of the linked players named, written as Parquet. */
  linkLines(ids: number[], dir: string, tag: string): Promise<LinkLinesFiles | null>
  /** Closes the database and ends the worker (after `CLOSE_TIMEOUT_MS` at most). */
  close(): Promise<void>
}

/** How long `close` waits for the worker to close the database before ending it anyway. */
export const CLOSE_TIMEOUT_MS = 3_000

/** Bundled beside the main entry by `electron.vite.config.ts`. */
export function statsWorkerPath(): string {
  return join(__dirname, 'statsWorker.js')
}

type Pending = { resolve: (value: unknown) => void; reject: (err: Error) => void }

export function startStatsWorker(
  init: StatsWorkerInit,
  onStep: (entry: StatsLogEntry) => void = () => {},
  workerPath: string = statsWorkerPath(),
  closeTimeoutMs: number = CLOSE_TIMEOUT_MS,
  /** The league's turn at a heavy step (`turns.ts`); a script's worker takes one at any time. */
  turn: LeagueTurn = ANY_TIME
): StatsClient {
  const worker = new Worker(workerPath, { workerData: init })
  const pending = new Map<number, Pending>()
  let nextId = 1
  let dead: Error | null = null

  const fail = (err: Error): void => {
    dead ??= err
    for (const p of pending.values()) p.reject(dead)
    pending.clear()
    // A worker that stopped is done with its turn and waits for none (`turnOf`: a turn it held the
    // league control gives back).
    turn.give()
  }
  worker.on('message', (reply: StatsReply) => {
    if (reply.kind === 'step') return onStep(reply.entry)
    if (reply.kind === 'fatal') return fail(new Error(`stats database: ${reply.error}`))
    if (reply.kind === 'turn') {
      if (!reply.take) return turn.give()
      void turn.take().then((granted) => {
        if (granted && !dead) worker.postMessage({ id: 0, kind: 'turn', ask: reply.ask })
      })
      return
    }
    const p = pending.get(reply.id)
    if (!p) return
    pending.delete(reply.id)
    if (reply.ok) p.resolve(reply.result)
    else p.reject(new Error(reply.error))
  })
  worker.on('error', (err) => fail(err))
  worker.on('exit', (code) => fail(new Error(`the stats worker stopped (exit ${code})`)))

  function request<T>(make: (id: number) => StatsRequest): Promise<T> {
    if (dead) return Promise.reject(dead)
    const id = nextId++
    return new Promise<T>((resolve, reject) => {
      pending.set(id, { resolve: resolve as (v: unknown) => void, reject })
      worker.postMessage(make(id))
    })
  }

  return {
    // However the refresh ends (done, failed, paused), the worker is done with its turn.
    refresh: (options = {}) =>
      request<StatsSyncResult>((id) => ({ id, kind: 'refresh', options })).finally(() =>
        turn.give()
      ),
    selfTest: () => request<SelfTestResult>((id) => ({ id, kind: 'selfTest' })),
    status: () => request<StatsStatus>((id) => ({ id, kind: 'status' })),
    data: () => request<StatsDataReport>((id) => ({ id, kind: 'data' })),
    pause: () => request<void>((id) => ({ id, kind: 'pause' })),
    resume: () => request<void>((id) => ({ id, kind: 'resume' })),
    query: (query) => request<StatsResult>((id) => ({ id, kind: 'query', query })),
    catalogue: () => request<MetricInfo[]>((id) => ({ id, kind: 'catalogue' })),
    seasons: () => request<StatsSeason[]>((id) => ({ id, kind: 'seasons' })),
    player: (player) => request<StatsPlayerInfo | null>((id) => ({ id, kind: 'player', player })),
    playerIndex: () => request<StatsIndexedPlayer[]>((id) => ({ id, kind: 'playerIndex' })),
    games: (season) => request<StatsGame[]>((id) => ({ id, kind: 'games', season })),
    game: (game) => request<StatsGameDetail | null>((id) => ({ id, kind: 'game', game })),
    standings: (season) => request<StatsStanding[]>((id) => ({ id, kind: 'standings', season })),
    matchups: (player, season, scope) =>
      request<StatsMatchups>((id) => ({ id, kind: 'matchups', player, season, scope })),
    gameMatchups: (game) =>
      request<StatsGameMatchups>((id) => ({ id, kind: 'gameMatchups', game })),
    officialsSeason: (season, gameTypes) =>
      request<StatsOfficialsSeason>((id) => ({ id, kind: 'officialsSeason', season, gameTypes })),
    officialCareer: (official, gameTypes) =>
      request<StatsOfficialCareer | null>((id) => ({
        id,
        kind: 'officialCareer',
        official,
        gameTypes
      })),
    onCourtUnits: (team, season, scope, size) =>
      request<StatsOnCourtUnits>((id) => ({ id, kind: 'onCourtUnits', team, season, scope, size })),
    withOrWithout: (player, teammate, season, scope) =>
      request<StatsWithOrWithout>((id) => ({
        id,
        kind: 'withOrWithout',
        player,
        teammate,
        season,
        scope
      })),
    profile: (player) => request<StatsProfile>((id) => ({ id, kind: 'profile', player })),
    lineups: (team, season, gameType, group, size) =>
      request<StatsLineups>((id) => ({ id, kind: 'lineups', team, season, gameType, group, size })),
    availability: (players) =>
      request<StatsAvailability[]>((id) => ({ id, kind: 'availability', players })),
    ratingHistory: (player) =>
      request<RatingHistory>((id) => ({ id, kind: 'ratingHistory', player })),
    playerGames: (player) =>
      request<StatsPlayerGames>((id) => ({ id, kind: 'playerGames', player })),
    gameListings: (games, players) =>
      request<StatsGameListing[]>((id) => ({ id, kind: 'gameListings', games, players })),
    attributeValues: (attribute, seasons) =>
      request<StatsAttributeValue[]>((id) => ({ id, kind: 'attributeValues', attribute, seasons })),
    coaches: (team, season) =>
      request<StatsCoach[]>((id) => ({ id, kind: 'coaches', team, season })),
    pictureAddresses: (picture, ids) =>
      request<StatsPictureAddress[]>((id) => ({ id, kind: 'pictureAddresses', picture, ids })),
    shots: (shot) => request<StatsShotChart>((id) => ({ id, kind: 'shots', request: shot })),
    assists: (a) => request<StatsAssistNetwork>((id) => ({ id, kind: 'assists', request: a })),
    gameFlow: (game) => request<StatsGameFlow>((id) => ({ id, kind: 'gameFlow', game })),
    linkSide: (dir, tag) =>
      request<LinkSideFiles | null>((id) => ({ id, kind: 'linkSide', dir, tag })),
    linkLines: (ids, dir, tag) =>
      request<LinkLinesFiles | null>((id) => ({ id, kind: 'linkLines', ids, dir, tag })),
    async close() {
      if (!dead) {
        let timer: NodeJS.Timeout | undefined
        await Promise.race([
          request((id) => ({ id, kind: 'close' })).catch(() => undefined),
          new Promise((resolve) => (timer = setTimeout(resolve, closeTimeoutMs)))
        ])
        clearTimeout(timer)
      }
      await worker.terminate()
    }
  }
}

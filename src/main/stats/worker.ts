import { parentPort, workerData } from 'node:worker_threads'
import {
  AT_ONCE_REQUESTS,
  type StatsReply,
  type StatsRequest,
  type StatsWorkerInit
} from './protocol'
import { openStatsService, type StatsService } from './service'

/**
 * Worker entry, bundled to `out/main/statsWorker.js`: the only thread that opens its league's stats
 * file (one worker per league, D36). Writes run one after another, in arrival order; reads run at once, so a screen never waits behind
 * a refresh.
 */
const port = parentPort
if (!port) throw new Error('statsWorker must run as a worker thread')
const post = (reply: StatsReply): void => port.postMessage(reply)

let queue: Promise<unknown> = Promise.resolve()
let service: StatsService | null = null

// The turn at a heavy step, held in the main process for every league (`turns.ts`). Each ask is
// numbered, so a grant that arrives after a wait was given up is not taken for the next ask's.
let asks = 0
let waiter: { ask: number; granted: () => void } | null = null
const turn = {
  take(signal: AbortSignal): Promise<boolean> {
    if (signal.aborted) return Promise.resolve(false)
    const ask = ++asks
    return new Promise<boolean>((resolve) => {
      // A pause or a close while it waits: give up the wait, and tell the main process.
      const stop = (): void => {
        if (waiter?.ask !== ask) return
        waiter = null
        post({ kind: 'turn', take: false, ask })
        resolve(false)
      }
      signal.addEventListener('abort', stop, { once: true })
      waiter = {
        ask,
        granted: () => {
          signal.removeEventListener('abort', stop)
          resolve(true)
        }
      }
      post({ kind: 'turn', take: true, ask })
    })
  },
  give(): void {
    post({ kind: 'turn', take: false, ask: asks })
  }
}

async function handle(request: StatsRequest): Promise<unknown> {
  if (!service) throw new Error('the stats database is not open')
  switch (request.kind) {
    case 'refresh':
      return service.refresh(request.options)
    case 'selfTest':
      return service.selfTest()
    case 'status':
      return service.status()
    case 'data':
      return service.data()
    case 'pause':
      return service.pause()
    case 'resume':
      return service.resume()
    case 'read':
      return service.read(request.sql)
    case 'query':
      return service.query(request.query)
    case 'catalogue':
      return service.catalogue()
    case 'seasons':
      return service.seasons()
    case 'player':
      return service.player(request.player)
    case 'playerIndex':
      return service.playerIndex()
    case 'games':
      return service.games(request.season)
    case 'game':
      return service.game(request.game)
    case 'standings':
      return service.standings(request.season)
    case 'matchups':
      return service.matchups(request.player, request.season, request.scope)
    case 'gameMatchups':
      return service.gameMatchups(request.game)
    case 'officialsSeason':
      return service.officialsSeason(request.season, request.gameTypes)
    case 'officialCareer':
      return service.officialCareer(request.official, request.gameTypes)
    case 'onCourtUnits':
      return service.onCourtUnits(request.team, request.season, request.scope, request.size)
    case 'withOrWithout':
      return service.withOrWithout(request.player, request.teammate, request.season, request.scope)
    case 'profile':
      return service.profile(request.player)
    case 'lineups':
      return service.lineups(
        request.team,
        request.season,
        request.gameType,
        request.group,
        request.size
      )
    case 'availability':
      return service.availability(request.players)
    case 'ratingHistory':
      return service.ratingHistory(request.player)
    case 'playerGames':
      return service.playerGames(request.player)
    case 'gameListings':
      return service.gameListings(request.games, request.players)
    case 'attributeValues':
      return service.attributeValues(request.attribute, request.seasons)
    case 'coaches':
      return service.coaches(request.team, request.season)
    case 'pictureAddresses':
      return service.pictureAddresses(request.picture, request.ids)
    case 'shots':
      return service.shots(request.request)
    case 'assists':
      return service.assists(request.request)
    case 'gameFlow':
      return service.gameFlow(request.game)
    case 'linkSide':
      return service.linkSide(request.dir, request.tag)
    case 'linkLines':
      return service.linkLines(request.ids, request.dir, request.tag)
    case 'close':
      await service.close()
      service = null
      return null
    case 'turn':
      // Answered where messages arrive (below), never queued.
      return null
  }
}

async function answer(request: StatsRequest): Promise<void> {
  try {
    post({ kind: 'reply', id: request.id, ok: true, result: await handle(request) })
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    post({ kind: 'reply', id: request.id, ok: false, error })
  }
}

openStatsService(workerData as StatsWorkerInit, (entry) => post({ kind: 'step', entry }), {
  turn
}).then(
  (opened) => {
    service = opened
    port.on('message', (request: StatsRequest) => {
      if (request.kind === 'turn') {
        if (waiter?.ask === request.ask) {
          const granted = waiter.granted
          waiter = null
          granted()
        }
        return
      }
      if (AT_ONCE_REQUESTS.has(request.kind)) {
        void answer(request)
        return
      }
      // A close must not wait behind a running write: stop it now, then close in turn.
      if (request.kind === 'close') service?.cancel()
      queue = queue.then(async () => {
        await answer(request)
        if (request.kind === 'close') port.close()
      })
    })
  },
  (err: unknown) => {
    post({ kind: 'fatal', error: err instanceof Error ? err.message : String(err) })
    port.close()
  }
)

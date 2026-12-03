import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openDatabase, type Db } from '@main/db/connection'
import { migrate } from '@main/db/migrate'
import { getLeagueSetting } from '@main/db/repos/settings'
import type { StatsClient } from '@main/stats/client'
import { createLeagueControl, type LeagueControl } from '@main/stats/leagueControl'
import type { LinksClient } from '@main/stats/links/protocol'
import { DOWNLOAD_KEY, leagueDownloads, setLeagueDownloads } from '@main/stats/leagueDownloads'
import { createTurns, type LeagueTurn } from '@main/stats/turns'
import type { LeagueId } from '@shared/leagues'
import type { LeagueDownload, LeagueDownloads } from '@shared/stats/types'

let dir: string | null = null
// Windows refuses to delete a database file that is still open, so each one opened is closed first.
const opened: Db[] = []
function open(path: string): Db {
  const db = openDatabase(path)
  opened.push(db)
  return db
}
afterEach(() => {
  for (const db of opened.splice(0)) {
    try {
      db.close()
    } catch {
      // The test closed it already.
    }
  }
  if (dir) rmSync(dir, { recursive: true, force: true })
  dir = null
})

/** A profile: a data folder with `metis.db` migrated, and the stats files named. */
function profile(files: string[] = []): { db: Db; dataDir: string } {
  dir = mkdtempSync(join(tmpdir(), 'metis-leagues-'))
  const db = open(join(dir, 'metis.db'))
  migrate(db)
  for (const f of files) writeFileSync(join(dir, f), 'x'.repeat(1000))
  return { db, dataDir: dir }
}

const free = (): number => 50 * 1024 ** 3
const byLeague = (d: LeagueDownloads): Record<string, LeagueDownload> =>
  Object.fromEntries(d.leagues.map((l) => [l.league, l]))

describe('leagueDownloads', () => {
  it('asks on a clean profile, before anything is downloaded', () => {
    const { db, dataDir } = profile()
    const d = leagueDownloads(db, dataDir, free)
    expect(d.decided).toBe(false)
    expect(d.leagues.map((l) => [l.league, l.on, l.hasData])).toEqual([
      ['nba', false, false],
      ['wnba', false, false],
      ['ncaam', false, false],
      ['ncaaw', false, false]
    ])
    expect(d.freeBytes).toBe(50 * 1024 ** 3)
    // Each league's first load needs its own measured room.
    expect(byLeague(d).nba.roomNeeded).toBe(6 * 1024 ** 3)
    expect(byLeague(d).wnba.roomNeeded).toBeLessThan(byLeague(d).nba.roomNeeded)
    expect(getLeagueSetting(db, 'nba', DOWNLOAD_KEY)).toBeNull()
  })

  it('keeps the NBA on and the WNBA off on an existing profile, and writes it down', () => {
    const { db, dataDir } = profile(['stats-nba.duckdb'])
    const d = leagueDownloads(db, dataDir, free)
    expect(d.decided).toBe(true)
    expect(byLeague(d).nba).toMatchObject({
      on: true,
      hasFile: true,
      hasData: true,
      fileBytes: 1000
    })
    expect(byLeague(d).wnba).toMatchObject({ on: false, hasFile: false, hasData: false })
    expect(getLeagueSetting(db, 'nba', DOWNLOAD_KEY)).toBe('on')
    expect(getLeagueSetting(db, 'wnba', DOWNLOAD_KEY)).toBe('off')
  })

  it('counts a profile from before files were per league as the NBA’s', () => {
    const { db, dataDir } = profile(['stats.duckdb'])
    expect(byLeague(leagueDownloads(db, dataDir, free)).nba.on).toBe(true)
  })

  it('keeps the user’s choice once made, whatever files are there', () => {
    const { db, dataDir } = profile(['stats-nba.duckdb'])
    setLeagueDownloads(db, { nba: false, wnba: true })
    const d = byLeague(leagueDownloads(db, dataDir, free))
    // Off with a file: still something to read, until it is deleted.
    expect(d.nba).toMatchObject({ on: false, hasFile: true, hasData: true })
    expect(d.wnba).toMatchObject({ on: true, hasFile: false, hasData: true })
  })

  it('treats a first-run answer of neither league as decided', () => {
    const { db, dataDir } = profile()
    setLeagueDownloads(db, { nba: false, wnba: false })
    expect(leagueDownloads(db, dataDir, free).decided).toBe(true)
  })
})

/** A worker that records what it was asked. */
function fakeClient(league: LeagueId, calls: string[]): StatsClient {
  return {
    refresh: vi.fn(async () => {
      calls.push(`refresh ${league}`)
      return { steps: [] }
    }),
    status: vi.fn(async () => ({ available: true, builtAt: 'b', paused: false, noRoom: null })),
    close: vi.fn(async () => {
      calls.push(`close ${league}`)
    })
  } as unknown as StatsClient
}

function control(
  files: string[] = [],
  failing: LeagueId[] = []
): {
  leagues: LeagueControl
  calls: string[]
  changed: LeagueId[]
  db: Db
  dataDir: string
} {
  const { db, dataDir } = profile(files)
  const calls: string[] = []
  const changed: LeagueId[] = []
  const leagues = createLeagueControl({
    db,
    dataDir,
    start: (league) => {
      if (failing.includes(league)) throw new Error('no worker')
      calls.push(`start ${league}`)
      return fakeClient(league, calls)
    },
    onChanged: (league) => changed.push(league),
    free,
    log: () => {}
  })
  return { leagues, calls, changed, db, dataDir }
}

// A worker opens a tick after it is asked for (`workerPool.ts`).
const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0))

describe('the league control', () => {
  it('starts nothing on a clean profile until the first run is answered', async () => {
    const { leagues, calls } = control()
    leagues.open()
    await flush()
    expect(calls).toEqual([])
    expect(leagues.client('nba')).toBeNull()
    expect((await leagues.reads('wnba').status()).noData).toMatch(/WNBA/)
    await leagues.setDownloads({ nba: true, wnba: true })
    await flush()
    expect(calls).toEqual(['start nba', 'start wnba', 'refresh nba', 'refresh wnba'])
  })

  it('opens an existing profile’s NBA and downloads nothing for the WNBA', async () => {
    const { leagues, calls } = control(['stats-nba.duckdb'])
    leagues.open()
    await flush()
    expect(calls).toEqual(['start nba', 'refresh nba'])
    leagues.refreshAll()
    await flush()
    expect(calls.filter((c) => c.includes('wnba'))).toEqual([])
  })

  it('turns a league off: its refresh stops, and its file stays readable', async () => {
    const { leagues, calls, changed } = control(['stats-nba.duckdb'])
    leagues.open()
    await flush()
    calls.length = 0
    await leagues.setDownloads({ wnba: true })
    await flush()
    expect(calls).toEqual(['start wnba', 'refresh wnba'])
    // The WNBA's first load writes its file.
    writeFileSync(join(dir!, 'stats-wnba.duckdb'), 'x')
    calls.length = 0
    await leagues.setDownloads({ wnba: false })
    // Closed, which interrupts a running refresh; the file stays readable, opened again on a read.
    expect(calls).toEqual(['close wnba'])
    leagues.refreshAll()
    await flush()
    expect(calls).toEqual(['close wnba', 'refresh nba'])
    await leagues.reads('wnba').status()
    expect(calls).toEqual(['close wnba', 'refresh nba', 'start wnba'])
    // Told once for each change, besides each refresh's own notice when it ends.
    expect(changed.filter((l) => l === 'wnba').length).toBeGreaterThanOrEqual(2)
  })

  it('deletes a league’s file only once it is off', async () => {
    const { leagues, dataDir, calls } = control(['stats-nba.duckdb', 'stats-wnba.duckdb'])
    leagues.open()
    await flush()
    await expect(leagues.deleteFile('wnba')).rejects.toThrow('Turn the WNBA off first.')
    await leagues.setDownloads({ wnba: false })
    const after = await leagues.deleteFile('wnba')
    expect(existsSync(join(dataDir, 'stats-wnba.duckdb'))).toBe(false)
    expect(existsSync(join(dataDir, 'stats-nba.duckdb'))).toBe(true)
    expect(after.leagues.find((l) => l.league === 'wnba')).toMatchObject({
      on: false,
      hasFile: false,
      hasData: false
    })
    expect(leagues.client('wnba')).toBeNull()
    expect(calls.at(-1)).toBe('close wnba')
  })

  it('says the stats are off for a league whose worker did not start', async () => {
    const { leagues } = control(['stats-nba.duckdb'], ['nba'])
    leagues.open()
    await flush()
    const status = await leagues.reads('nba').status()
    expect(status.available).toBe(false)
    expect(status.noData).toBeUndefined()
  })
})

/**
 * At most two leagues build at once (D22, `turns.ts`): three leagues' plays and models steps together
 * took the app past 4 GB at the upgrade's first refresh. Each league's fake refresh downloads at once,
 * then asks for a turn and builds until the test ends it.
 */
describe('the leagues build two at a time', () => {
  function building(on: Partial<Record<LeagueId, boolean>>): {
    leagues: LeagueControl
    calls: string[]
    most: () => number
    end: (league: LeagueId, how?: 'done' | 'fail' | 'pause' | 'die') => Promise<void>
    endRead: (league: LeagueId) => Promise<void>
    slowCloses: () => () => void
  } {
    const files = [
      'stats-nba.duckdb',
      'stats-wnba.duckdb',
      'stats-ncaam.duckdb',
      'stats-ncaaw.duckdb'
    ]
    const { db, dataDir } = profile(files)
    setLeagueDownloads(db, on)
    const calls: string[] = []
    const now = new Set<LeagueId>()
    let most = 0
    const ending = new Map<LeagueId, (how: 'done' | 'fail' | 'pause' | 'die') => void>()
    const reads = new Map<LeagueId, () => void>()
    // While set, a worker's close takes until the test lets it end.
    let closeGate: Promise<void> | null = null
    const worker = (league: LeagueId, turn: LeagueTurn): StatsClient => {
      // A closed worker gives up its wait, as the real one does when its close aborts the refresh.
      let closed = false
      // A worker that died answers nothing more.
      let dead = false
      return {
        refresh: async () => {
          calls.push(`files ${league}`)
          if (!(await turn.take()) || closed) {
            turn.give()
            return { steps: [] }
          }
          calls.push(`build ${league}`)
          now.add(league)
          most = Math.max(most, now.size)
          const how = await new Promise<'done' | 'fail' | 'pause' | 'die'>((r) =>
            ending.set(league, r)
          )
          now.delete(league)
          // A failed or paused refresh does not give its turn back itself: the control does.
          if (how === 'fail') throw new Error('out of memory')
          if (how === 'die') {
            dead = true
            turn.give()
            throw new Error('the stats worker stopped (exit 1)')
          }
          if (how === 'done') turn.give()
          return { steps: [] }
        },
        status: async () => {
          if (dead) throw new Error('the stats worker stopped (exit 1)')
          return { available: true, builtAt: 'b', busy: true, paused: false, noRoom: null }
        },
        catalogue: async () => {
          calls.push(`catalogue ${league}`)
          return []
        },
        // A read that runs until the test ends it.
        query: () =>
          new Promise((resolve) => {
            calls.push(`query ${league}`)
            reads.set(league, () => resolve({ rows: [] }))
          }),
        close: async () => {
          closed = true
          calls.push(`close ${league}`)
          ending.get(league)?.('pause')
          // The real client gives the turn back when its worker exits.
          turn.give()
          await closeGate
          calls.push(`closed ${league}`)
        }
      } as unknown as StatsClient
    }
    const leagues = createLeagueControl({
      db,
      dataDir,
      start: (league, turn) => {
        calls.push(`start ${league}`)
        return worker(league, turn)
      },
      turns: createTurns(2),
      onChanged: () => {},
      free,
      log: () => {}
    })
    const end = async (
      league: LeagueId,
      how: 'done' | 'fail' | 'pause' | 'die' = 'done'
    ): Promise<void> => {
      const finish = ending.get(league)
      if (!finish) throw new Error(`${league} is not building`)
      ending.delete(league)
      finish(how)
      await flush()
    }
    const endRead = async (league: LeagueId): Promise<void> => {
      reads.get(league)?.()
      reads.delete(league)
      await flush()
    }
    /** Makes closes wait until the returned function lets them end. */
    const slowCloses = (): (() => void) => {
      let open: () => void = () => {}
      closeGate = new Promise<void>((r) => (open = r))
      return () => {
        closeGate = null
        open()
      }
    }
    return { leagues, calls, most: () => most, end, endRead, slowCloses }
  }
  const ALL = { nba: true, wnba: true, ncaam: true, ncaaw: true }
  const builds = (calls: string[]): string[] => calls.filter((c) => c.startsWith('build'))

  it('downloads in every league at once, builds two at a time, in the listed order', async () => {
    const { leagues, calls, most, end } = building(ALL)
    leagues.refreshAll()
    await flush()
    expect(calls.filter((c) => c.startsWith('files'))).toEqual([
      'files nba',
      'files wnba',
      'files ncaam',
      'files ncaaw'
    ])
    expect(builds(calls)).toEqual(['build nba', 'build wnba'])
    await end('wnba')
    expect(builds(calls)).toEqual(['build nba', 'build wnba', 'build ncaam'])
    // Its worker closed, giving back what the build used, before NCAA Men began.
    expect(calls.indexOf('build ncaam')).toBeGreaterThan(calls.indexOf('close wnba'))
    await end('nba')
    await end('ncaam')
    await end('ncaaw')
    expect(builds(calls)).toEqual(['build nba', 'build wnba', 'build ncaam', 'build ncaaw'])
    expect(most()).toBe(2)
  })

  it('answers every read of a league waiting its turn, and its status says what it waits for', async () => {
    const { leagues, calls, end } = building(ALL)
    leagues.refreshAll()
    await flush()
    await leagues.reads('ncaaw').catalogue()
    expect(calls).toContain('catalogue ncaaw')
    expect((await leagues.reads('ncaam').status()).waitingFor).toEqual(['NBA', 'WNBA'])
    expect((await leagues.reads('ncaaw').status()).waitingFor).toEqual(['NBA', 'WNBA'])
    // A league building waits for nothing.
    expect((await leagues.reads('nba').status()).waitingFor).toBeUndefined()
    await end('nba')
    expect((await leagues.reads('ncaaw').status()).waitingFor).toEqual(['WNBA', 'NCAA Men'])
    expect((await leagues.reads('ncaam').status()).waitingFor).toBeUndefined()
  })

  it('frees the turn of a refresh that fails or is paused', async () => {
    const { leagues, calls, most, end } = building(ALL)
    leagues.refreshAll()
    await flush()
    await end('nba', 'fail')
    expect(builds(calls).at(-1)).toBe('build ncaam')
    await end('wnba', 'pause')
    expect(builds(calls).at(-1)).toBe('build ncaaw')
    expect(most()).toBe(2)
  })

  it('frees the turn of a league turned off while it builds', async () => {
    const { leagues, calls, end } = building(ALL)
    leagues.refreshAll()
    await flush()
    await leagues.setDownloads({ wnba: false })
    await flush()
    expect(calls).toContain('close wnba')
    expect(builds(calls).at(-1)).toBe('build ncaam')
    await end('nba')
    expect(builds(calls).at(-1)).toBe('build ncaaw')
  })

  it('gives the turn on only once the worker that built has closed, after any read still running', async () => {
    const { leagues, calls, end, endRead } = building(ALL)
    leagues.refreshAll()
    await flush()
    const reading = leagues.reads('wnba').query({} as never)
    await flush()
    await end('wnba')
    // The WNBA's build is over, but a read holds its worker: NCAA Men waits, and says so.
    expect(builds(calls)).toEqual(['build nba', 'build wnba'])
    expect(calls).not.toContain('close wnba')
    expect((await leagues.reads('ncaam').status()).waitingFor).toEqual(['NBA', 'WNBA'])
    await endRead('wnba')
    await reading
    await flush()
    const closed = calls.indexOf('close wnba')
    expect(closed).toBeGreaterThan(-1)
    expect(calls.indexOf('build ncaam')).toBeGreaterThan(closed)
    // The next read of the WNBA opens its worker again.
    await leagues.reads('wnba').catalogue()
    expect(calls.slice(-2)).toEqual(['start wnba', 'catalogue wnba'])
  })

  it('passes the turn only once the close has ended, and answers a read made during it', async () => {
    const { leagues, calls, end, slowCloses } = building(ALL)
    leagues.refreshAll()
    await flush()
    const letClose = slowCloses()
    await end('wnba')
    // Closing, not closed: NCAA Men still waits.
    expect(calls).toContain('close wnba')
    expect(calls).not.toContain('closed wnba')
    expect(builds(calls)).toEqual(['build nba', 'build wnba'])
    // A read of the WNBA meanwhile waits for the close, then opens its worker again: never a failure.
    const reading = leagues.reads('wnba').catalogue()
    await flush()
    expect(calls).not.toContain('catalogue wnba')
    letClose()
    await expect(reading).resolves.toEqual([])
    await flush()
    const closed = calls.indexOf('closed wnba')
    expect(calls.indexOf('build ncaam')).toBeGreaterThan(closed)
    expect(calls.lastIndexOf('start wnba')).toBeGreaterThan(closed)
    expect(calls).toContain('catalogue wnba')
  })

  it('frees the turn of a league whose worker dies mid-build', async () => {
    const { leagues, calls, most, end } = building(ALL)
    leagues.refreshAll()
    await flush()
    await end('nba', 'die')
    expect(calls).toContain('close nba')
    expect(builds(calls).at(-1)).toBe('build ncaam')
    expect(most()).toBe(2)
  })

  it('lets a quit close every worker, building or waiting, and leaves no turn held', async () => {
    const { leagues, calls } = building(ALL)
    leagues.refreshAll()
    await flush()
    await leagues.close()
    await flush()
    expect(calls.filter((c) => c.startsWith('close ')).sort()).toEqual([
      'close nba',
      'close ncaam',
      'close ncaaw',
      'close wnba'
    ])
    // Each building refresh ended with its worker (a pause here), and no waiting one began to build.
    expect(builds(calls)).toEqual(['build nba', 'build wnba'])
  })
})

/**
 * The league workers through the pool (D22's addition of 2026-11-22): a refresh of a league not on
 * screen opens its worker and the paired league's for the links step, both close once idle, and a
 * closed league's status answers without opening it.
 */
describe('the league workers, opened for what needs them and closed when idle', () => {
  function lifecycle(): {
    leagues: LeagueControl
    calls: string[]
    tick: (ms: number) => Promise<void>
  } {
    const { db, dataDir } = profile(['stats-nba.duckdb', 'stats-ncaam.duckdb'])
    setLeagueDownloads(db, { nba: true, ncaam: true })
    const calls: string[] = []
    let now = 0
    let next = 1
    const timers = new Map<number, { at: number; fn: () => void }>()
    const tick = async (ms: number): Promise<void> => {
      now += ms
      for (const [id, t] of [...timers]) {
        if (t.at <= now) {
          timers.delete(id)
          t.fn()
        }
      }
      for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0))
    }
    const worker = (league: LeagueId): StatsClient =>
      ({
        refresh: async () => {
          calls.push(`refresh ${league}`)
          return { steps: [{ rowsWritten: 3 }] }
        },
        status: async () => ({
          available: true,
          builtAt: `${league} built`,
          paused: false,
          noRoom: null
        }),
        linkSide: async () => {
          calls.push(`linkSide ${league}`)
          return null
        },
        linkLines: async () => {
          calls.push(`linkLines ${league}`)
          return null
        },
        catalogue: async () => [],
        close: async () => void calls.push(`close ${league}`)
      }) as unknown as StatsClient
    const links = {
      ping: async () => undefined,
      refreshPaired: async () => [],
      ingestSide: async () => undefined,
      ingestLines: async () => undefined,
      linkedIds: async () => [1],
      counts: async () => ({}),
      failed: async () => undefined,
      close: async () => void calls.push('close links')
    } as unknown as LinksClient
    const leagues = createLeagueControl({
      db,
      dataDir,
      start: (league) => {
        calls.push(`start ${league}`)
        return worker(league)
      },
      startLinks: () => {
        calls.push('start links')
        return links
      },
      onChanged: () => {},
      free,
      log: () => {},
      idleMs: 60_000,
      setTimer: (fn, ms) => {
        const id = next++
        timers.set(id, { at: now + ms, fn })
        return id
      },
      clearTimer: (t) => void timers.delete(t as number)
    })
    return { leagues, calls, tick }
  }

  it('opens a league not on screen for its refresh and the paired league for the links step, then closes them', async () => {
    const { leagues, calls, tick } = lifecycle()
    leagues.onScreen('wnba')
    leagues.refresh('nba')
    await tick(0)
    expect(calls).toEqual([
      'start nba',
      'refresh nba',
      'start links',
      'linkSide nba',
      'start ncaam',
      'linkLines ncaam',
      'linkLines nba'
    ])
    await tick(60_000)
    expect(calls.slice(-3).sort()).toEqual(['close links', 'close nba', 'close ncaam'])
    expect(leagues.client('nba')).toBeNull()
    // Its status, kept as it closed, answers without opening it.
    calls.length = 0
    expect((await leagues.reads('nba').status()).builtAt).toBe('nba built')
    expect(calls).toEqual([])
    // Any other read opens it again.
    await leagues.reads('nba').catalogue()
    expect(calls).toEqual(['start nba'])
  })

  it('answers a status read of an open worker without keeping it open past its idle delay', async () => {
    const { leagues, calls, tick } = lifecycle()
    leagues.onScreen('wnba')
    await leagues.reads('nba').catalogue()
    await tick(50_000)
    // Read every few seconds, as a window or a script watching each league does: never a hold.
    for (let i = 0; i < 3; i++) {
      expect((await leagues.reads('nba').status()).builtAt).toBe('nba built')
      await tick(3_000)
    }
    await tick(1_000)
    expect(calls).toEqual(['start nba', 'close nba'])
    expect(leagues.client('nba')).toBeNull()
  })

  it('keeps the league on screen open until a refresh writes rows, then reopens it on the next read', async () => {
    const { leagues, calls, tick } = lifecycle()
    leagues.onScreen('ncaam')
    await leagues.reads('ncaam').status()
    await tick(120_000)
    expect(leagues.client('ncaam')).not.toBeNull()
    leagues.refresh('ncaam')
    await tick(0)
    await tick(60_000)
    expect(calls).toContain('close ncaam')
    expect(leagues.client('ncaam')).toBeNull()
    await leagues.reads('ncaam').catalogue()
    expect(calls.at(-1)).toBe('start ncaam')
  })
})

describe('pairedIds, for favourites (D49)', () => {
  function linked(
    files: string[],
    answer: () => Promise<[string, string][]>
  ): { leagues: LeagueControl; started: string[] } {
    const { db, dataDir } = profile(files)
    const started: string[] = []
    const leagues = createLeagueControl({
      db,
      dataDir,
      start: (league) => fakeClient(league, []),
      onChanged: () => {},
      free,
      log: () => {},
      startLinks: () => {
        started.push('links')
        return {
          ping: async () => undefined,
          pairedIds: answer,
          close: async () => undefined
        } as unknown as LinksClient
      }
    })
    return { leagues, started }
  }

  it('reads the links worker where the links file is there', async () => {
    const { leagues, started } = linked(['links.duckdb'], async () => [['4870562', '1642843']])
    expect(await leagues.pairedIds('ncaam', ['4870562'])).toEqual(new Map([['4870562', '1642843']]))
    expect(started).toEqual(['links'])
    await leagues.close()
  })

  it('answers nothing, and starts no worker, with no links file', async () => {
    const { leagues, started } = linked([], async () => [['1', '2']])
    expect(await leagues.pairedIds('ncaam', ['1'])).toEqual(new Map())
    expect(started).toEqual([])
  })

  it('answers nothing for no ids, and when the read fails', async () => {
    const { leagues, started } = linked(['links.duckdb'], async () => {
      throw new Error('the links file is not open')
    })
    expect(await leagues.pairedIds('nba', [])).toEqual(new Map())
    expect(started).toEqual([])
    expect(await leagues.pairedIds('nba', ['1'])).toEqual(new Map())
    await leagues.close()
  })

  it('answers nothing where leagues are not linked in this build', async () => {
    const { leagues } = control(['links.duckdb'])
    expect(await leagues.pairedIds('nba', ['1'])).toEqual(new Map())
  })
})

describe('a refresh asked by hand', () => {
  function byHand(
    status: Record<string, unknown> = {},
    failing = false
  ): { leagues: LeagueControl; asked: unknown[]; changed: LeagueId[] } {
    const { db, dataDir } = profile(['stats-nba.duckdb'])
    const asked: unknown[] = []
    const changed: LeagueId[] = []
    const leagues = createLeagueControl({
      db,
      dataDir,
      start: () => {
        if (failing) throw new Error('no worker')
        return {
          refresh: vi.fn(async (options?: unknown) => {
            asked.push(options)
            return { steps: [] }
          }),
          status: vi.fn(async () => ({
            available: true,
            builtAt: 'b',
            busy: false,
            paused: false,
            noRoom: null,
            ...status
          })),
          close: vi.fn(async () => {})
        } as unknown as StatsClient
      },
      onChanged: (league) => changed.push(league),
      free,
      log: () => {}
    })
    return { leagues, asked, changed }
  }

  it('forces the refresh of a league that is on and idle, and the daily one stays unforced', async () => {
    const { leagues, asked, changed } = byHand()
    expect(await leagues.refreshNow('nba')).toBe(true)
    await flush()
    await flush()
    expect(asked).toEqual([{ force: true }])
    expect(changed).toContain('nba')
    leagues.refresh('nba')
    await flush()
    await flush()
    expect(asked).toEqual([{ force: true }, undefined])
  })

  it('starts nothing for a league that is off, paused or already loading', async () => {
    const off = byHand()
    expect(await off.leagues.refreshNow('wnba')).toBe(false)
    const paused = byHand({ paused: true })
    expect(await paused.leagues.refreshNow('nba')).toBe(false)
    const busy = byHand({ busy: true })
    expect(await busy.leagues.refreshNow('nba')).toBe(false)
    await flush()
    await flush()
    expect([...off.asked, ...paused.asked, ...busy.asked]).toEqual([])
  })

  it('answers even when no worker could open, so the panel never waits on it', async () => {
    const { leagues, asked, changed } = byHand({}, true)
    await leagues.refreshNow('nba')
    await flush()
    await flush()
    expect(asked).toEqual([])
    expect(changed).toContain('nba')
  })
})

/**
 * The pictures read a professional league's logo addresses after a refresh that wrote rows, through
 * the worker the refresh still holds: never after one that wrote nothing, and never opening a worker.
 */
describe('the pictures after a refresh (D57)', () => {
  function withPictures(
    rowsWritten: number,
    afterWrite?: (league: LeagueId, client: StatsClient) => Promise<unknown>
  ): {
    leagues: LeagueControl
    calls: string[]
  } {
    const { db, dataDir } = profile(['stats-nba.duckdb'])
    setLeagueDownloads(db, { nba: true })
    const calls: string[] = []
    const leagues = createLeagueControl({
      db,
      dataDir,
      start: (league) => {
        calls.push(`start ${league}`)
        return {
          refresh: async () => {
            calls.push(`refresh ${league}`)
            return { steps: [{ rowsWritten }] }
          },
          status: async () => ({ available: true, builtAt: 'b', paused: false, noRoom: null }),
          pictureAddresses: async () => {
            calls.push(`pictureAddresses ${league}`)
            return []
          },
          close: async () => void calls.push(`close ${league}`)
        } as unknown as StatsClient
      },
      onChanged: (league) => void calls.push(`changed ${league}`),
      afterWrite:
        afterWrite ??
        (async (league, client) => {
          calls.push(`afterWrite ${league}`)
          await client.pictureAddresses('team', null)
        }),
      free,
      log: () => {}
    })
    return { leagues, calls }
  }

  it('tells the window first, then hands the refresh’s own worker to the pictures', async () => {
    const { leagues, calls } = withPictures(3)
    leagues.refresh('nba')
    await vi.waitFor(() => expect(calls).toContain('pictureAddresses nba'))
    expect(calls.slice(0, 5)).toEqual([
      'start nba',
      'refresh nba',
      'changed nba',
      'afterWrite nba',
      'pictureAddresses nba'
    ])
    expect(calls.filter((c) => c === 'start nba')).toHaveLength(1)
  })

  it('never waits for a slow or hung read: the refresh ends and the next one runs beside it', async () => {
    let answered = false
    const { leagues, calls } = withPictures(3, async (league) => {
      calls.push(`afterWrite ${league}`)
      // Never answers while the test looks: a read stuck behind the worker.
      await new Promise(() => undefined)
      answered = true
    })
    leagues.refresh('nba')
    await vi.waitFor(() => expect(calls).toContain('afterWrite nba'))
    expect(calls.indexOf('changed nba')).toBeLessThan(calls.indexOf('afterWrite nba'))
    expect(await leagues.refreshNow('nba')).toBe(true)
    await vi.waitFor(() => expect(calls.filter((c) => c === 'refresh nba')).toHaveLength(2))
    await vi.waitFor(() => expect(calls.filter((c) => c === 'changed nba')).toHaveLength(2))
    expect(calls.filter((c) => c === 'start nba')).toHaveLength(1)
    expect(answered).toBe(false)
  })

  it('reads nothing for the pictures after a refresh that wrote nothing', async () => {
    const { leagues, calls } = withPictures(0)
    leagues.refresh('nba')
    await vi.waitFor(() => expect(calls).toContain('changed nba'))
    expect(calls).not.toContain('afterWrite nba')
    expect(calls).not.toContain('pictureAddresses nba')
  })
})

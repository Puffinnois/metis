import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as identity from '@main/stats/identity'
import * as models from '@main/stats/models/build'
import * as plays from '@main/stats/derived/playBuilders'
import type { Downloads } from '@main/stats/download'
import type { StepTurn } from '@main/stats/protocol'
import type { SourceFile } from '@main/stats/sources'
import { refreshStats, STATS_MODELS_STEP, STATS_PLAYS_STEP } from '@main/stats/sync'
import { openTestDb, tempDir, writeFixture } from '../../fixtures/stats'
import { LEAGUES } from '@shared/leagues'

/** What ran, in order: the builds, the turns, the file loads. */
const { events } = vi.hoisted(() => ({ events: [] as string[] }))

vi.mock('@main/stats/identity', () => ({
  canBuildIdentity: vi.fn(async () => true),
  identityStale: vi.fn(async () => false),
  markIdentityStale: vi.fn(async () => undefined),
  buildIdentity: vi.fn(async () => {
    events.push('identity')
    return 7
  })
}))

vi.mock('@main/stats/derived/build', () => ({
  canDerive: vi.fn(async () => true),
  derivedStale: vi.fn(async () => false),
  markDerivedStale: vi.fn(async () => undefined),
  buildDerived: vi.fn(async () => {
    events.push('derived')
    return 11
  })
}))

vi.mock('@main/stats/derived/published', () => ({
  canBuildPublished: vi.fn(() => false),
  publishedStale: vi.fn(async () => false),
  markPublishedStale: vi.fn(async () => undefined),
  buildPublished: vi.fn(async () => 13),
  publishedBootstrap: vi.fn(() => []),
  PUBLISHED_LATE_SOURCES: []
}))

vi.mock('@main/stats/derived/playBuilders', () => ({
  canBuildPlays: vi.fn(async () => true),
  playsDue: vi.fn(async () => false),
  markPlaySeason: vi.fn(async () => undefined),
  buildPlays: vi.fn(async () => {
    events.push('plays')
    return 17
  })
}))

vi.mock('@main/stats/models/build', () => ({
  canBuildModels: vi.fn(async () => true),
  modelsDue: vi.fn(async () => false),
  markModelSeason: vi.fn(async () => undefined),
  buildModels: vi.fn(async () => {
    events.push('models')
    return 19
  }),
  modelsBootstrap: vi.fn(() => [])
}))

const NOW = new Date('2026-11-05T12:00:00Z')
const CURRENT = 2027

const source = (id: string, tier: SourceFile['tier']): SourceFile => ({
  id,
  table: `src_${id}`,
  release: 'r',
  stem: id,
  tier,
  grain: 'row',
  version: 1,
  firstSeason: CURRENT,
  allSeasons: false,
  shared: false
})

const CORE = source('core_file', 'core')
const PLAYS = source('plays_file', 'plays')

beforeEach(() => {
  events.length = 0
  vi.mocked(plays.playsDue).mockResolvedValue(false)
  vi.mocked(models.modelsDue).mockResolvedValue(false)
  vi.mocked(identity.identityStale).mockResolvedValue(false)
  // A season is due once any file wrote rows.
  vi.mocked(models.markModelSeason).mockImplementation(async () => {
    vi.mocked(models.modelsDue).mockResolvedValue(true)
  })
  vi.mocked(plays.markPlaySeason).mockImplementation(async () => {
    vi.mocked(plays.playsDue).mockResolvedValue(true)
  })
})

/** A turn that records each take and give, granting as told. */
const recording = (grant: () => boolean = () => true): StepTurn => ({
  take: async () => {
    events.push('take')
    return grant()
  },
  give: () => void events.push('give')
})

async function run(
  sources: SourceFile[],
  turn: StepTurn,
  cancelled: () => boolean = () => false,
  /** The files have not changed since the last refresh: the daily refresh of a quiet league. */
  unchanged = false
): Promise<{ steps: string[]; running: number }> {
  const db = await openTestDb()
  const file = await writeFixture(db, tempDir(), 'a.parquet', 'SELECT 1 AS x')
  const downloads: Downloads = {
    fetchFile: async (url) => {
      events.push(`file ${url.split('/').pop()}`)
      if (unchanged) return { kind: 'unchanged' }
      return { kind: 'file', path: file, etag: null, bytes: 1 }
    },
    removeFile: async () => undefined
  }
  const { steps } = await refreshStats(
    { db, league: LEAGUES.nba, downloads, now: () => NOW, turn, cancelled },
    {},
    sources
  )
  const left = await db.get<{ n: number }>(
    "SELECT count(*)::INTEGER AS n FROM sync_log WHERE status = 'running'"
  )
  return { steps: steps.map((s) => `${s.source} ${s.status}`), running: left?.n ?? 0 }
}

describe('a refresh’s heavy steps, in one turn', () => {
  it('takes the turn before its first heavy step and holds it to the end; files wait for none', async () => {
    const { steps } = await run([CORE, PLAYS], recording())
    expect(steps).toEqual([
      'stats:core_file:2027 ok',
      'stats:identity ok',
      'stats:derived ok',
      'stats:plays_file:2027 ok',
      `${STATS_PLAYS_STEP} ok`,
      `${STATS_MODELS_STEP} ok`
    ])
    // One take and one give around every build: never given up between the game tables and the
    // plays, so the league is never left half built while another takes its place.
    expect(events.filter((e) => !e.startsWith('file'))).toEqual([
      'take',
      'identity',
      'derived',
      'plays',
      'models',
      'give'
    ])
    // The downloads ran ahead of the turn.
    expect(events.indexOf('take')).toBeGreaterThan(events.findIndex((e) => e.startsWith('file')))
  })

  it('takes no turn at all when no heavy step is due, as a quiet league’s daily refresh', async () => {
    const { steps } = await run([CORE, PLAYS], recording(), () => false, true)
    expect(steps).toEqual(['stats:core_file:2027 ok', 'stats:plays_file:2027 ok'])
    expect(events.filter((e) => e === 'take' || e === 'give')).toEqual([])
  })

  it('gives the turn back once when a heavy step fails, and logs the failure', async () => {
    vi.mocked(plays.buildPlays).mockRejectedValueOnce(new Error('out of memory'))
    const { steps } = await run([PLAYS], recording())
    expect(steps).toEqual([
      'stats:plays_file:2027 ok',
      `${STATS_PLAYS_STEP} error`,
      `${STATS_MODELS_STEP} ok`
    ])
    expect(events.filter((e) => !e.startsWith('file'))).toEqual(['take', 'models', 'give'])
  })

  it('runs and logs no heavy step when the refresh stops while it waits, as a quit or a pause does', async () => {
    let stopped = false
    // The wait ends unanswered: the worker's controller aborted it.
    const turn = recording(() => {
      stopped = true
      return false
    })
    const { steps, running } = await run([CORE, PLAYS], turn, () => stopped)
    // The files loaded before the stop stay loaded, as any interrupted refresh leaves them.
    expect(steps).toEqual(['stats:core_file:2027 ok', 'stats:plays_file:2027 ok'])
    expect(events.filter((e) => ['identity', 'derived', 'plays', 'models'].includes(e))).toEqual([])
    expect(running).toBe(0)
    // The wait it gave up is given back too, so the main process never counts it.
    expect(events.filter((e) => e === 'give').length).toBe(
      events.filter((e) => e === 'take').length
    )
  })
})

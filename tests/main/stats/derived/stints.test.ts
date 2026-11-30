import { beforeEach, describe, expect, it } from 'vitest'
import type { StatsDb } from '@main/stats/db'
import { PLAY_BUILDERS } from '@main/stats/derived/playBuilders'
import { PLAY_COLUMNS } from '@main/stats/derived/plays'
import { inspect } from '@main/stats/derived/sql'
import {
  PLAYER_STINTS,
  PLAYER_STINTS_COLUMNS,
  playerStintsSql,
  STINT_BUILDERS,
  stintsBootstrap
} from '@main/stats/derived/stints'
import { gameTable } from '@main/stats/derived/gameTables'
import { LEAGUES, type League } from '@shared/leagues'
import { openTestDb } from '../../../fixtures/stats'

/**
 * The stints of each player-game (T1703.3). The NBA's from substitutions: a game of two quarters by hand,
 * each rule at its boundary. The colleges' from the feed's own rows, with the box score for the players no
 * row names.
 */
let db: StatsDb
const HOME = 1
const AWAY = 2

beforeEach(async () => {
  db = await openTestDb()
})

type Cols = ReadonlyArray<readonly [string, string]>
const ddl = (name: string, columns: Cols): string =>
  `CREATE OR REPLACE TABLE ${name} (${columns.map(([n, t]) => `${n} ${t}`).join(', ')})`

interface Row {
  seq: number
  period: number
  clock: number
  kind: string
  team?: number
  player?: number
  action?: string
  text?: string
}

const TEN = [101, 102, 103, 104, 105, 201, 202, 203, 204, 205]

/** The game, its plays as `play_nba` and, for the NBA, as the feed's rows with the ten on each. */
async function write(
  rows: Row[],
  opts: {
    type?: string
    ten?: Record<number, number[]>
    box?: [player: number, team: number, seconds: number][]
  } = {}
): Promise<void> {
  await db.exec(
    `CREATE OR REPLACE TABLE game AS SELECT 'G1' AS game_id, '0022500001' AS nba_game_id, 2026 AS season,
       '${opts.type ?? 'regular'}' AS game_type, DATE '2026-01-10' AS game_date,
       ${HOME}::BIGINT AS home_team_id, ${AWAY}::BIGINT AS away_team_id, true AS played`
  )
  await db.exec(ddl('play_nba', PLAY_COLUMNS))
  for (const r of rows) {
    await db.exec(
      `INSERT INTO play_nba (game_id, season, game_type, game_date, seq, period, clock, team_id, player_id, kind, action, home)
       VALUES ('G1', 2026, 'regular', DATE '2026-01-10', ${r.seq}, ${r.period}, ${r.clock}, ${r.team ?? 'NULL'},
         ${r.player ?? 'NULL'}, '${r.kind}', ${r.action ? `'${r.action}'` : 'NULL'}, true)`
    )
  }
  // The feed's rows beside them: the description of a substitution and the ten at each.
  const pro = `CREATE OR REPLACE TABLE src_nba_pbp AS SELECT * FROM (VALUES ${rows
    .map((r) => {
      const ten = opts.ten?.[r.seq] ?? TEN
      return `('0022500001', ${r.seq}, ${r.seq * 10}, 2026, ${r.text ? `'${r.text}'` : 'NULL'}, NULL, NULL, ${ten.join(', ')})`
    })
    .join(
      ', '
    )}) t(game_id, order_index, action_number, season, description, player_name, player_name_i,
      ${TEN.map((_, i) => (i < 5 ? `off_player_${i + 1}` : `def_player_${i - 4}`)).join(', ')})`
  await db.exec(pro.replaceAll(/\s+/g, ' '))
  const box =
    opts.box ??
    [...TEN, 106].map((p) => [p, p < 200 ? HOME : AWAY, 600] as [number, number, number])
  await db.exec(
    `CREATE OR REPLACE TABLE player_game AS SELECT * FROM (VALUES ${box
      .map(([p, t, s]) => `('G1', ${p}::BIGINT, ${t}::BIGINT, 2026, ${s})`)
      .join(', ')}) v(game_id, player_id, team_id, season, seconds)`
  )
  await db.exec(
    `CREATE OR REPLACE TABLE player AS SELECT * FROM (VALUES ${[...TEN, 106]
      .map((p) => `(${p}::BIGINT, 'Player Name${p}')`)
      .join(', ')}) v(player_id, name)`
  )
}

async function build(league: League): Promise<void> {
  await db.exec(ddl(PLAYER_STINTS, PLAYER_STINTS_COLUMNS))
  const have = await inspect(db)
  await db.exec(`INSERT INTO ${PLAYER_STINTS} ${playerStintsSql(have, 2026, league)}`)
}

type Out = { stint_n: number; stint_time: number; stint_longest: number; stint_games: number }
const of = async (player: number): Promise<Out | null> => {
  const r = await db.get<Record<string, unknown>>(
    `SELECT stint_n, stint_time, stint_longest, stint_games FROM ${PLAYER_STINTS} WHERE player_id = ${player}`
  )
  return r
    ? (Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)])) as unknown as Out)
    : null
}

const period = (seq: number, p: number, clock: number): Row => ({
  seq,
  period: p,
  clock,
  kind: 'period'
})
const sub = (seq: number, p: number, clock: number, off: number, on: number): Row => ({
  seq,
  period: p,
  clock,
  kind: 'substitution',
  team: off < 200 ? HOME : AWAY,
  player: off,
  text: `SUB: Name${on} FOR Name${off}`
})

describe('the NBA’s stints', () => {
  it('counts a stay over a break between periods as one, and a return as another', async () => {
    await write([
      period(1, 1, 720),
      sub(2, 1, 600, 101, 106),
      // 101 comes back at 5:00 of the first, and 106 leaves.
      sub(3, 1, 300, 106, 101),
      period(4, 1, 0),
      period(5, 2, 720),
      sub(6, 2, 200, 101, 106),
      period(7, 2, 0)
    ])
    await build(LEAGUES.nba)
    // 101: 0 to 120 s, then 420 s to 1,240 s across the break (300 + 520 s).
    expect(await of(101)).toEqual({
      stint_n: 2,
      stint_time: 9400,
      stint_longest: 8200,
      stint_games: 1
    })
    // 106: 10:00 to 5:00 of the first, then 3:20 to the end of the second.
    expect(await of(106)).toEqual({
      stint_n: 2,
      stint_time: 5000,
      stint_longest: 3000,
      stint_games: 1
    })
    // 102 never left: both quarters.
    expect(await of(102)).toEqual({
      stint_n: 1,
      stint_time: 14400,
      stint_longest: 14400,
      stint_games: 1
    })
  })

  it('does not count an out and in at the same moment, or a stay of no time', async () => {
    await write([
      period(1, 1, 720),
      sub(2, 1, 600, 101, 106),
      sub(3, 1, 600, 106, 101),
      period(4, 1, 0)
    ])
    await build(LEAGUES.nba)
    expect(await of(101)).toMatchObject({ stint_n: 1, stint_time: 7200 })
    expect(await of(106)).toBeNull()
  })

  it('times an overtime from its own five minutes', async () => {
    await write([
      period(1, 4, 720),
      period(2, 4, 0),
      period(3, 5, 300),
      sub(4, 5, 100, 101, 106),
      period(5, 5, 0)
    ])
    await build(LEAGUES.nba)
    // 0 to 12:00 of the fourth and 3:20 of overtime, one stint; 106 the last 1:40.
    expect(await of(101)).toEqual({
      stint_n: 1,
      stint_time: 9200,
      stint_longest: 9200,
      stint_games: 1
    })
    expect(await of(106)).toMatchObject({ stint_n: 1, stint_time: 1000 })
  })

  it('merges a player taken off twice with no substitution back between that it can name', async () => {
    await write([
      period(1, 1, 720),
      sub(2, 1, 600, 101, 106),
      // 106 stays on; 101 is taken off again, a substitution back in was never matched to them.
      { ...sub(3, 1, 300, 101, 102), text: 'SUB: Nobody FOR Name101' },
      period(4, 1, 0)
    ])
    await build(LEAGUES.nba)
    expect(await of(101)).toMatchObject({ stint_n: 1, stint_time: 4200 })
  })

  it('merges stays inside a longer one already held', async () => {
    await write([
      period(1, 1, 720),
      sub(2, 1, 600, 101, 106),
      // Off again at 5:00 with no substitution back it can name: the second leaves from the start.
      { ...sub(3, 1, 300, 101, 102), text: 'SUB: Nobody FOR Name101' },
      // Two short stays the feed lists late, both inside what is held.
      { ...sub(4, 1, 650, 106, 101), team: HOME },
      { ...sub(5, 1, 640, 101, 106), team: HOME },
      { ...sub(6, 1, 620, 106, 101), team: HOME },
      { ...sub(7, 1, 610, 101, 106), team: HOME },
      period(8, 1, 0)
    ])
    await build(LEAGUES.nba)
    expect(await of(101)).toMatchObject({ stint_n: 1, stint_time: 4200 })
  })

  it('gives an All-Star game no row, and no season without its plays', async () => {
    const rows = [period(1, 1, 720), sub(2, 1, 600, 101, 106), period(3, 1, 0)]
    await write(rows, { type: 'all-star' })
    await build(LEAGUES.nba)
    expect(await db.all(`SELECT * FROM ${PLAYER_STINTS}`)).toEqual([])
    await write(rows)
    await db.exec('DROP TABLE src_nba_pbp')
    await build(LEAGUES.nba)
    expect(await db.all(`SELECT * FROM ${PLAYER_STINTS}`)).toEqual([])
  })

  it('keeps the game’s season type, date and team', async () => {
    await write([period(1, 1, 720), period(2, 1, 0)])
    await build(LEAGUES.nba)
    expect(
      await db.get(
        `SELECT season, game_type, game_id, team_id::INTEGER AS team_id, game_date::VARCHAR AS d FROM ${PLAYER_STINTS} WHERE player_id = 101`
      )
    ).toEqual({ season: 2026, game_type: 'regular', game_id: 'G1', team_id: HOME, d: '2026-01-10' })
  })
})

describe('the colleges’ stints', () => {
  const row = (
    seq: number,
    p: number,
    clock: number,
    player: number,
    came: boolean,
    named = ''
  ): Row => ({
    seq,
    period: p,
    clock,
    kind: 'substitution',
    team: player < 200 ? HOME : AWAY,
    player,
    action: `${named}${came ? 'Enters Game' : 'Leaves Game'}`
  })
  const end = (seq: number, p: number): Row => ({ seq, period: p, clock: 0, kind: 'other' })
  const men = LEAGUES.ncaam
  const women = LEAGUES.ncaaw

  async function college(rows: Row[], box: [number, number, number][] = []): Promise<void> {
    await write(rows, { box: [[9999, HOME, 10], ...box] })
    await db.exec('CREATE OR REPLACE TABLE src_ncaa_pbp AS SELECT 1 AS x')
  }

  it('reads the feed’s rows: on at the tip when the first is a leave, to the end when the last is an entry', async () => {
    await college([
      row(1, 1, 900, 101, false),
      row(2, 1, 900, 106, true),
      row(3, 1, 600, 106, false),
      row(4, 1, 600, 101, true),
      row(5, 2, 300, 101, false),
      end(6, 2)
    ])
    await build(men)
    // 101: 20:00 to 15:00, then 10:00 of the first half over the break to 5:00 of the second.
    expect(await of(101)).toEqual({
      stint_n: 2,
      stint_time: 10 * (300 + 600 + 900),
      stint_longest: 15000,
      stint_games: 1
    })
    expect(await of(106)).toMatchObject({ stint_n: 1, stint_time: 3000 })
  })

  it('merges a leave and an entry at the same moment, and reads a row with the player’s name before it', async () => {
    await college([
      row(1, 1, 900, 101, true, "PIERCE,D''#393aAUNTRAY "),
      row(2, 1, 600, 101, false),
      row(3, 1, 600, 101, true),
      end(4, 2)
    ])
    await build(men)
    // In at 15:00 of the first half, out and in at 10:00, to the end of the second: 900 - 300 + 1,200 + ...
    expect(await of(101)).toMatchObject({ stint_n: 1, stint_time: 10 * (2400 - 300) })
  })

  it('takes nothing from the first of two entries, or the second of two leaves', async () => {
    await college([
      row(1, 1, 1000, 101, true),
      row(2, 1, 800, 101, true),
      row(3, 1, 600, 101, false),
      row(4, 1, 400, 102, false),
      row(5, 1, 300, 102, false),
      end(6, 2)
    ])
    await build(men)
    // From the second entry (13:20) to the leave (10:00).
    expect(await of(101)).toMatchObject({ stint_n: 1, stint_time: 2000 })
    expect(await of(102)).toMatchObject({ stint_n: 1, stint_time: 8000 })
  })

  it('gives a player with no row the whole game only when the box score has them for it', async () => {
    const rows = [row(1, 1, 900, 101, false), end(2, 2)]
    await college(rows, [
      // Named by the feed, so read from it, whatever the box score has them for.
      [101, HOME, 2400],
      [301, HOME, 2400],
      [302, HOME, 2340],
      [303, HOME, 2339]
    ])
    await build(men)
    expect(await of(301)).toMatchObject({ stint_n: 1, stint_time: 24000, stint_longest: 24000 })
    expect(await of(302)).toMatchObject({ stint_n: 1, stint_time: 24000 })
    expect(await of(303)).toBeNull()
    // A player the feed names is read from it, whatever the box score says.
    expect(await of(101)).toMatchObject({ stint_n: 1, stint_time: 3000 })
  })

  it('times the women’s quarters of ten minutes and an overtime', async () => {
    await college([row(1, 1, 300, 101, false), row(2, 4, 600, 101, true), end(3, 5)])
    await build(women)
    // Off at 5:00 of the first; back for the fourth quarter and the overtime.
    expect(await of(101)).toEqual({
      stint_n: 2,
      stint_time: 10 * (300 + 600 + 300),
      stint_longest: 9000,
      stint_games: 1
    })
  })

  it('counts no one’s row in another game, and no play that is not a substitution', async () => {
    await college([
      row(1, 1, 900, 101, false),
      { ...row(2, 1, 600, 101, true), kind: 'other' },
      end(3, 2)
    ])
    await build(men)
    expect(await of(101)).toMatchObject({ stint_n: 1, stint_time: 3000 })
  })
})

describe('the stints table', () => {
  it('has the columns its builder declares, is made empty, and is in the play layer and the engine', async () => {
    await write([period(1, 1, 720), period(2, 1, 0)])
    await build(LEAGUES.nba)
    const cols = async (): Promise<string[][]> =>
      (
        await db.all<{ column_name: string; data_type: string }>(
          `SELECT column_name, data_type FROM duckdb_columns() WHERE table_name = '${PLAYER_STINTS}' ORDER BY column_index`
        )
      ).map((r) => [r.column_name, r.data_type])
    const want = PLAYER_STINTS_COLUMNS.map(([n, t]) => [n, t])
    expect(await cols()).toEqual(want)
    await db.exec(`DROP TABLE ${PLAYER_STINTS}`)
    for (const sql of stintsBootstrap()) await db.exec(sql)
    expect(await cols()).toEqual(want)
    const at = PLAY_BUILDERS.findIndex((b) => b.table === PLAYER_STINTS)
    expect(at).toBeGreaterThan(PLAY_BUILDERS.findIndex((b) => b.table === 'play_nba'))
    expect(STINT_BUILDERS[0].reads).toEqual(['play_nba'])
    expect(gameTable(PLAYER_STINTS)?.key).toBe('player_id')
    expect(gameTable(PLAYER_STINTS)?.components).toEqual([
      'stint_n',
      'stint_time',
      'stint_longest',
      'stint_games'
    ])
  })
})

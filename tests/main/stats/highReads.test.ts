import { beforeEach, describe, expect, it } from 'vitest'
import type { StatsDb } from '@main/stats/db'
import { BUILT_AT_NEXT_REFRESH } from '@main/stats/engine/compile'
import { readPlayerGames } from '@main/stats/highReads'
import { countOf, GAME_COUNTS } from '@shared/stats/highs'
import { openTestDb } from '../../fixtures/stats'

/** A player's game lines (Plan T1703.3) on rows in the shape of `player_game`, out of order. */
let db: StatsDb

const COUNTS = GAME_COUNTS.map((c) => `${c} INTEGER`).join(', ')
const line = (over: Record<string, string> = {}): string =>
  GAME_COUNTS.map((c) => over[c] ?? '0').join(', ')

beforeEach(async () => {
  db = await openTestDb()
  await db.exec('DROP TABLE IF EXISTS player_game')
  await db.exec('DROP TABLE IF EXISTS team')
  for (const t of ['game', 'player_attributes', 'player_season_attributes'])
    await db.exec(`DROP TABLE IF EXISTS ${t}`)
  await db.exec('CREATE TABLE team (team_id BIGINT, season INTEGER, code VARCHAR)')
  await db.exec("INSERT INTO team VALUES (10, 2025, 'SEA'), (10, 2026, 'OKC'), (20, 2026, 'BOS')")
})

const build = async (): Promise<void> => {
  await db.exec(`CREATE TABLE player_game (player_id BIGINT, game_id VARCHAR, team_id BIGINT,
    season INTEGER, game_type VARCHAR, game_date DATE, opponent_id BIGINT, home BOOLEAN,
    wins INTEGER, losses INTEGER, ${COUNTS})`)
  await db.exec(`INSERT INTO player_game VALUES
    (1, 'c', 10, 2026, 'playoffs', DATE '2026-04-20', 20, false, 0, 1, ${line({ pts: '31', plus_minus: 'NULL' })}),
    (1, 'a', 10, 2025, 'regular', DATE '2024-11-01', 99, true, 1, 0, ${line({ pts: '12' })}),
    (1, 'b2', 10, 2026, 'regular', DATE '2025-11-01', 20, true, 1, 0, ${line({ pts: '20' })}),
    (1, 'b1', 10, 2026, 'regular', DATE '2025-11-01', 20, true, 1, 0, ${line({ pts: '10' })}),
    (2, 'a', 20, 2025, 'regular', DATE '2024-11-01', 10, false, 0, 1, ${line()})`)
}

describe('a player’s game lines', () => {
  it('gives every line of every game type, oldest first, a day’s two games by id', async () => {
    await build()
    const { games, reason } = await readPlayerGames(db, '1')
    expect(reason).toBeNull()
    expect(games.map((g) => g.gameId)).toEqual(['a', 'b1', 'b2', 'c'])
    expect(games.map((g) => g.gameType)).toEqual(['regular', 'regular', 'regular', 'playoffs'])
    expect(games.map((g) => countOf(g, 'pts'))).toEqual([12, 10, 20, 31])
  })

  it('names each side by its code that season, and a team the season lacks by none', async () => {
    await build()
    const { games } = await readPlayerGames(db, '1')
    expect(games.map((g) => [g.team, g.opponent, g.opponentId])).toEqual([
      ['SEA', null, '99'],
      ['OKC', 'BOS', '20'],
      ['OKC', 'BOS', '20'],
      ['OKC', 'BOS', '20']
    ])
    expect(games[0]).toMatchObject({ date: '2024-11-01', season: 2025, home: true, won: true })
    expect(games[3].won).toBe(false)
  })

  it('keeps a zero as 0 and a missing count as null', async () => {
    await build()
    const { games } = await readPlayerGames(db, '1')
    expect(countOf(games[3], 'plus_minus')).toBeNull()
    expect(countOf(games[2], 'plus_minus')).toBe(0)
    expect(countOf(games[2], 'stl')).toBe(0)
  })

  it('reads a count the table lacks as null', async () => {
    await build()
    await db.exec('ALTER TABLE player_game DROP COLUMN plus_minus')
    const { games } = await readPlayerGames(db, '1')
    expect(games.map((g) => countOf(g, 'plus_minus'))).toEqual([null, null, null, null])
    expect(countOf(games[3], 'pts')).toBe(31)
  })

  it('gives the year the draft lists them in, and none in a file without the attributes', async () => {
    await build()
    expect((await readPlayerGames(db, '1')).draftYear).toBeNull()
    await db.exec('CREATE TABLE player_attributes (player_id BIGINT, draft_year INTEGER)')
    await db.exec('INSERT INTO player_attributes VALUES (1, 1984), (2, NULL)')
    expect((await readPlayerGames(db, '1')).draftYear).toBe(1984)
    expect((await readPlayerGames(db, '2')).draftYear).toBeNull()
  })

  it('answers no games for a player with no line, or an id that is no number', async () => {
    await build()
    expect(await readPlayerGames(db, '7')).toEqual({
      playerId: '7',
      games: [],
      draftYear: null,
      start: {
        draftYear: null,
        firstSeason: null,
        experience: null,
        class: null,
        divisionI: null,
        rosteredBefore: null
      },
      gaps: null,
      reason: null
    })
    expect((await readPlayerGames(db, 'x')).games).toEqual([])
  })

  it('says a file without the table is built at the next refresh', async () => {
    expect(await readPlayerGames(db, '1')).toEqual({
      playerId: '1',
      games: [],
      draftYear: null,
      start: {
        draftYear: null,
        firstSeason: null,
        experience: null,
        class: null,
        divisionI: null,
        rosteredBefore: null
      },
      gaps: null,
      reason: BUILT_AT_NEXT_REFRESH
    })
  })

  it('gives where the career began: the draft, the first season, its experience, class and division', async () => {
    await build()
    // One row per player, as the real table has: its draft the latest that lists them.
    await db.exec('CREATE TABLE player_attributes (player_id BIGINT, draft_year INTEGER)')
    await db.exec('INSERT INTO player_attributes VALUES (1, 1993), (2, NULL)')
    await db.exec(
      'CREATE TABLE player_season_attributes (player_id BIGINT, season INTEGER, experience INTEGER, class VARCHAR)'
    )
    await db.exec(
      "INSERT INTO player_season_attributes VALUES (1, 2025, 0, 'Fr.'), (1, 2026, 1, 'So.'), (2, 2025, NULL, NULL)"
    )
    expect((await readPlayerGames(db, '1')).start).toEqual({
      draftYear: 1993,
      firstSeason: 2025,
      experience: 0,
      class: 'Fr.',
      divisionI: null,
      rosteredBefore: false
    })
    // A null experience reads as none.
    expect((await readPlayerGames(db, '2')).start).toEqual({
      draftYear: null,
      firstSeason: 2025,
      experience: null,
      class: null,
      divisionI: null,
      rosteredBefore: false
    })
    // A file without the class column reads it as none.
    await db.exec('ALTER TABLE player_season_attributes DROP COLUMN class')
    expect((await readPlayerGames(db, '1')).start.class).toBeNull()
  })

  it('gives a player with no season-attributes row their first season and nothing else', async () => {
    await build()
    await db.exec(
      'CREATE TABLE player_season_attributes (player_id BIGINT, season INTEGER, experience INTEGER, class VARCHAR)'
    )
    await db.exec("INSERT INTO player_season_attributes VALUES (2, 2025, 4, 'Sr.')")
    expect((await readPlayerGames(db, '1')).start).toEqual({
      draftYear: null,
      firstSeason: 2025,
      experience: null,
      class: null,
      divisionI: null,
      rosteredBefore: false
    })
  })

  it('says whether every team of the first season was Division I, where the teams say', async () => {
    await build()
    await db.exec('ALTER TABLE team ADD COLUMN division_i BOOLEAN')
    await db.exec('UPDATE team SET division_i = true')
    expect((await readPlayerGames(db, '1')).start.divisionI).toBe(true)
    // Their 2025 team outside Division I: a later Division I season does not change it.
    await db.exec('UPDATE team SET division_i = false WHERE team_id = 10 AND season = 2025')
    expect((await readPlayerGames(db, '1')).start.divisionI).toBe(false)
  })

  it('reads a season split with a side the teams do not list, or no team, as not Division I', async () => {
    await build()
    await db.exec('ALTER TABLE team ADD COLUMN division_i BOOLEAN')
    await db.exec('UPDATE team SET division_i = true')
    await db.exec(
      `INSERT INTO player_game VALUES (1, 'z', 77, 2025, 'regular', DATE '2024-11-08', 99, true, 1, 0, ${line()})`
    )
    expect((await readPlayerGames(db, '1')).start.divisionI).toBe(false)
    await db.exec("UPDATE player_game SET team_id = NULL WHERE game_id = 'z'")
    expect((await readPlayerGames(db, '1')).start.divisionI).toBe(false)
  })

  it('says whether a roster lists them in a season before their first game here', async () => {
    await build()
    await db.exec(
      'CREATE TABLE player_season_attributes (player_id BIGINT, season INTEGER, experience INTEGER, class VARCHAR)'
    )
    await db.exec("INSERT INTO player_season_attributes VALUES (1, 2025, NULL, 'Fr.')")
    expect((await readPlayerGames(db, '1')).start.rosteredBefore).toBe(false)
    // On a roster in 2024, injured, with no game: games before the data may hide there.
    await db.exec("INSERT INTO player_season_attributes VALUES (1, 2024, NULL, 'Fr.')")
    expect((await readPlayerGames(db, '1')).start.rosteredBefore).toBe(true)
  })

  it('gives the played games of their teams with no line for that team, in the seasons they played there', async () => {
    await build()
    await db.exec(`CREATE TABLE game (game_id VARCHAR, season INTEGER, game_type VARCHAR, game_date DATE,
      home_team_id BIGINT, away_team_id BIGINT, played BOOLEAN)`)
    await db.exec(`INSERT INTO game VALUES
      ('a', 2025, 'regular', DATE '2024-11-01', 10, 99, true),
      ('gap', 2026, 'regular', DATE '2025-12-01', 30, 10, true),
      ('later', 2026, 'regular', DATE '2026-03-01', 10, 30, false),
      ('other', 2026, 'regular', DATE '2025-12-02', 30, 40, true),
      ('old', 2024, 'regular', DATE '2023-12-01', 10, 30, true)`)
    expect((await readPlayerGames(db, '1')).gaps).toEqual([
      { date: '2025-12-01', season: 2026, gameType: 'regular' }
    ])
  })

  it('says the gaps are unknown where the file cannot say: no game table, or a column missing', async () => {
    await build()
    expect((await readPlayerGames(db, '1')).gaps).toBeNull()
    await db.exec(`CREATE TABLE game (game_id VARCHAR, season INTEGER, game_type VARCHAR, game_date DATE,
      home_team_id BIGINT, away_team_id BIGINT)`)
    expect((await readPlayerGames(db, '1')).gaps).toBeNull()
  })

  it('does not count a forfeit as a gap: no player could appear in it', async () => {
    await build()
    await db.exec(`CREATE TABLE game (game_id VARCHAR, season INTEGER, game_type VARCHAR, game_date DATE,
      home_team_id BIGINT, away_team_id BIGINT, played BOOLEAN, forfeit_winner_id BIGINT)`)
    await db.exec(`INSERT INTO game VALUES
      ('forfeit', 2026, 'regular', DATE '2025-12-01', 30, 10, true, 30),
      ('gap', 2026, 'regular', DATE '2026-01-05', 10, 30, true, NULL)`)
    expect((await readPlayerGames(db, '1')).gaps).toEqual([
      { date: '2026-01-05', season: 2026, gameType: 'regular' }
    ])
  })
})

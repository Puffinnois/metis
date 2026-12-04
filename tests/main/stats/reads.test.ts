import { beforeEach, describe, expect, it } from 'vitest'
import type { StatsDb } from '@main/stats/db'
import {
  parsePeriods,
  readGame,
  readGames,
  readLineups,
  readMatchups,
  readPlayer,
  readPlayerIndex,
  readStandings
} from '@main/stats/reads'
import { openTestDb } from '../../fixtures/stats'

const BOS = 1610612738
const OKC = 1610612760

let db: StatsDb

beforeEach(async () => {
  db = await openTestDb()
})

/** `game`, `team` and `team_game`, as a build leaves them. */
async function addSchedule(): Promise<void> {
  await db.exec(`CREATE TABLE game (game_id VARCHAR, nba_game_id VARCHAR, espn_game_id BIGINT,
    season INTEGER, game_type VARCHAR, game_date DATE, home_team_id BIGINT, away_team_id BIGINT,
    home_score BIGINT, away_score BIGINT, played BOOLEAN)`)
  await db.exec(`CREATE TABLE team (season INTEGER, team_id BIGINT, code VARCHAR, name VARCHAR)`)
  await db.exec(`CREATE TABLE team_game (game_id VARCHAR, season INTEGER, box_games INTEGER,
    seconds INTEGER)`)
  await db.exec(`INSERT INTO team VALUES
    (2026, ${BOS}, 'BOS', 'Boston Celtics'), (2026, ${OKC}, 'OKC', 'Oklahoma City Thunder')`)
  await db.exec(`INSERT INTO game VALUES
    ('late', 'late', 11, 2026, 'regular', DATE '2026-01-05', ${BOS}, ${OKC}, 100, 90, true),
    ('ot', 'ot', 12, 2026, 'regular', DATE '2026-01-03', ${OKC}, ${BOS}, 120, 118, true),
    ('pre', 'pre', 13, 2026, 'preseason', DATE '2025-10-02', ${BOS}, 99, 80, 70, true),
    ('next', 'next', 14, 2026, 'regular', DATE '2026-03-01', ${BOS}, ${OKC}, 0, 0, false),
    ('other', 'other', 15, 2025, 'regular', DATE '2025-01-01', ${BOS}, ${OKC}, 1, 2, true)`)
  await db.exec(`INSERT INTO team_game VALUES
    ('late', 2026, 1, 14400), ('late', 2026, 1, 14400),
    ('ot', 2026, 1, 17400), ('ot', 2026, 1, 17400),
    ('pre', 2026, 0, NULL)`)
}

describe('a season’s games', () => {
  it('lists them by date, with the score only once played', async () => {
    await addSchedule()
    const games = await readGames(db, 2026)
    expect(games.map((g) => g.id)).toEqual(['pre', 'ot', 'late', 'next'])
    expect(games[2]).toMatchObject({
      date: '2026-01-05',
      type: 'regular',
      played: true,
      hasBox: true,
      overtimes: 0,
      home: { id: String(BOS), code: 'BOS', name: 'Boston Celtics', score: 100 },
      away: { id: String(OKC), code: 'OKC', score: 90 }
    })
    expect(games[3]).toMatchObject({ played: false, hasBox: false, overtimes: null })
    expect(games[3].home.score).toBeNull()
  })

  it('reads overtime from the team’s minutes: 240 in regulation, 25 more per period', async () => {
    await addSchedule()
    const games = await readGames(db, 2026)
    expect(games.find((g) => g.id === 'ot')?.overtimes).toBe(2)
  })

  it('has no box score for a preseason game, and names a side no team row knows', async () => {
    await addSchedule()
    await db.exec(`CREATE TABLE src_nba_schedule (game_id VARCHAR, season INTEGER,
      home_team_abbreviation VARCHAR, home_team_name VARCHAR, away_team_abbreviation VARCHAR,
      away_team_name VARCHAR)`)
    await db.exec(
      `INSERT INTO src_nba_schedule VALUES ('pre', 2026, 'BOS', 'Celtics', 'RMD', 'Real Madrid')`
    )
    const pre = (await readGames(db, 2026)).find((g) => g.id === 'pre')
    expect(pre).toMatchObject({
      hasBox: false,
      overtimes: null,
      away: { id: '99', code: 'RMD', name: 'Real Madrid' }
    })
  })

  it('says a side not known yet is to be decided', async () => {
    await addSchedule()
    await db.exec(`INSERT INTO game VALUES
      ('tbd', 'tbd', 16, 2026, 'cup-final', DATE '2026-02-01', NULL, NULL, NULL, NULL, false)`)
    const tbd = (await readGames(db, 2026)).find((g) => g.id === 'tbd')
    expect(tbd?.home).toEqual({ id: null, code: 'TBD', name: 'To be decided', score: null })
  })

  it('says whose box score it holds, side by side: one team’s can be in before the other’s', async () => {
    await addSchedule()
    // A build's team_game names each team's row.
    await db.exec(`DROP TABLE team_game`)
    await db.exec(`CREATE TABLE team_game (game_id VARCHAR, season INTEGER, team_id BIGINT,
      box_games INTEGER, seconds INTEGER)`)
    await db.exec(`INSERT INTO team_game VALUES
      ('late', 2026, ${BOS}, 1, 14400), ('late', 2026, ${OKC}, 0, NULL),
      ('ot', 2026, ${OKC}, 1, 17400), ('ot', 2026, ${BOS}, 1, 17400)`)
    const games = await readGames(db, 2026)
    const late = games.find((g) => g.id === 'late')!
    expect(late.hasBox).toBe(true)
    expect(late.home).toMatchObject({ id: String(BOS), hasBox: true })
    expect(late.away).toMatchObject({ id: String(OKC), hasBox: false })
    const ot = games.find((g) => g.id === 'ot')!
    expect([ot.home.hasBox, ot.away.hasBox]).toEqual([true, true])
    // A game not played yet has neither.
    expect(games.find((g) => g.id === 'next')?.home.hasBox).toBe(false)
  })

  it('leaves a side’s box score unsaid where team_game names no team', async () => {
    await addSchedule()
    const late = (await readGames(db, 2026)).find((g) => g.id === 'late')!
    expect(late.home.hasBox).toBeUndefined()
  })

  it('is empty before the tables are built', async () => {
    await expect(readGames(db, 2026)).resolves.toEqual([])
  })
})

describe('a game’s facts', () => {
  const addEspn = async (home: string | null, away: string | null): Promise<void> => {
    await db.exec(`CREATE TABLE src_espn_schedule (game_id BIGINT, attendance DOUBLE,
      venue_full_name VARCHAR, venue_address_city VARCHAR, notes_headline VARCHAR,
      home_linescores VARCHAR, away_linescores VARCHAR)`)
    await db.exec(
      `INSERT INTO src_espn_schedule VALUES (11, 18984, 'TD Garden', 'Boston', 'NBA Cup', ?, ?)`,
      [home ?? '', away ?? '']
    )
  }

  it('reads the periods from ESPN’s text', () => {
    expect(
      parsePeriods(`[{'displayValue': '23', 'period': 1, 'value': 23.0}
 {'displayValue': '19', 'period': 2, 'value': 19.0}]`)
    ).toEqual([23, 19])
    expect(parsePeriods(null)).toEqual([])
  })

  it('keeps periods that add up to the final score', async () => {
    await addSchedule()
    await addEspn(`[{'value': 60.0} {'value': 40.0}]`, `[{'value': 50.0} {'value': 40.0}]`)
    await expect(readGame(db, 'late')).resolves.toEqual({
      id: 'late',
      venue: 'TD Garden',
      city: 'Boston',
      attendance: 18984,
      note: 'NBA Cup',
      periods: { home: [60, 40], away: [50, 40] },
      officials: [],
      elo: null
    })
  })

  it('adds the crew from the NBA officials file, and gives one to a game ESPN lacks', async () => {
    await addSchedule()
    await addEspn(`[{'value': 60.0} {'value': 40.0}]`, `[{'value': 50.0} {'value': 40.0}]`)
    await db.exec(`CREATE TABLE src_nba_officials (official_id BIGINT, first_name VARCHAR,
      last_name VARCHAR, jersey_num VARCHAR, season INTEGER, game_id VARCHAR, season_type_id VARCHAR)`)
    await db.exec(`INSERT INTO src_nba_officials VALUES
      (2, 'Eric', 'Dalen', '37  ', 2026, 'late', '2'), (1, 'Zach', 'Zarba', '15  ', 2026, 'late', '2')`)
    expect((await readGame(db, 'late'))?.officials).toEqual([
      { id: '2', name: 'Eric Dalen' },
      { id: '1', name: 'Zach Zarba' }
    ])
    await db.exec('DROP TABLE src_espn_schedule')
    expect(await readGame(db, 'late')).toMatchObject({
      venue: null,
      officials: [{ id: '2' }, { id: '1' }]
    })
  })

  it('drops periods that do not, and those the source does not have', async () => {
    await addSchedule()
    await addEspn(`[{'value': 60.0}]`, `[{'value': 50.0}]`)
    expect((await readGame(db, 'late'))?.periods).toBeNull()
    await db.exec(`UPDATE src_espn_schedule SET home_linescores = '', away_linescores = ''`)
    expect((await readGame(db, 'late'))?.periods).toBeNull()
  })

  it('reads nothing for a game ESPN does not have', async () => {
    await addSchedule()
    await addEspn(null, null)
    await expect(readGame(db, 'other')).resolves.toBeNull()
  })
})

describe('a player', () => {
  const addPlayer = async (): Promise<void> => {
    await addSchedule()
    await db.exec(`CREATE TABLE player (player_id BIGINT, name VARCHAR)`)
    await db.exec(`INSERT INTO player VALUES (1, 'Ana Traded'), (-5, 'Old Timer')`)
    await db.exec(`CREATE TABLE player_season (player_id BIGINT, season INTEGER, game_type VARCHAR,
      team_id BIGINT, last_team_id BIGINT, last_date DATE, position VARCHAR)`)
    await db.exec(`INSERT INTO player_season VALUES
      (1, 2025, 'regular', NULL, ${BOS}, DATE '2025-04-01', 'G'),
      (1, 2026, 'regular', NULL, ${OKC}, DATE '2026-04-01', 'F'),
      (1, 2026, 'regular', ${OKC}, ${OKC}, DATE '2026-04-01', 'F'),
      (1, 2026, 'all-star', NULL, 91, DATE '2026-02-15', NULL)`)
  }

  it('reads their seasons, latest position and team', async () => {
    await addPlayer()
    await expect(readPlayer(db, '1')).resolves.toMatchObject({
      id: '1',
      name: 'Ana Traded',
      position: 'F',
      team: { id: String(OKC), code: 'OKC' },
      seasons: [2025, 2026],
      height: null,
      school: null
    })
  })

  it('reads the latest roster line, as published', async () => {
    await addPlayer()
    await db.exec(`CREATE TABLE src_nba_rosters (player_id BIGINT, season INTEGER, num VARCHAR,
      height VARCHAR, weight VARCHAR, birth_date VARCHAR, school VARCHAR)`)
    await db.exec(`INSERT INTO src_nba_rosters VALUES
      (1, 2025, '7', '6-5', '200', 'JAN 2, 1999', 'Old School'),
      (1, 2026, '23', '6-6', '210', 'JAN 2, 1999', '')`)
    await expect(readPlayer(db, '1')).resolves.toMatchObject({
      number: '23',
      height: '6-6',
      weight: '210',
      birthDate: 'JAN 2, 1999',
      school: null
    })
  })

  it('lists everyone with a game for the search, their last season and team (T1304.5)', async () => {
    await addPlayer()
    await db.exec(`INSERT INTO player VALUES (2, 'Bo Earlier'), (3, 'Al Staronly'), (4, NULL)`)
    await db.exec(`INSERT INTO player_season VALUES
      (2, 2025, 'regular', NULL, ${BOS}, DATE '2025-03-01', 'C'),
      (2, 2025, 'playoffs', NULL, ${OKC}, DATE '2025-05-01', 'C'),
      (3, 2026, 'all-star', NULL, 91, DATE '2026-02-15', NULL),
      (4, 2026, 'regular', NULL, ${BOS}, DATE '2026-01-01', NULL)`)
    // Newest season first; a traded player's last team; a game in the playoffs counts; nobody with
    // only an All-Star game or no name, and nobody with no game (Old Timer).
    await expect(readPlayerIndex(db)).resolves.toEqual([
      { id: '1', name: 'Ana Traded', lastSeason: 2026, team: 'OKC' },
      { id: '2', name: 'Bo Earlier', lastSeason: 2025, team: null }
    ])
    await db.exec(`INSERT INTO team VALUES (2025, ${OKC}, 'OKC', 'Oklahoma City Thunder')`)
    await expect(readPlayerIndex(db)).resolves.toContainEqual({
      id: '2',
      name: 'Bo Earlier',
      lastSeason: 2025,
      team: 'OKC'
    })
  })

  it('lists nobody before the tables are built', async () => {
    await expect(readPlayerIndex(db)).resolves.toEqual([])
  })

  it('knows a player only ESPN knows, and nobody for an id nobody has', async () => {
    await addPlayer()
    await expect(readPlayer(db, '-5')).resolves.toMatchObject({ name: 'Old Timer', seasons: [] })
    await expect(readPlayer(db, '999')).resolves.toBeNull()
    await expect(readPlayer(db, 'not a number')).resolves.toBeNull()
  })
})

describe('the standings', () => {
  const COLUMNS = `team_id BIGINT, season INTEGER, team_city VARCHAR, team_name VARCHAR,
    conference VARCHAR, division VARCHAR, playoff_rank BIGINT, division_rank BIGINT, wins BIGINT,
    losses BIGINT, win_pct DOUBLE, conference_games_back DOUBLE, division_games_back DOUBLE,
    home VARCHAR, road VARCHAR, conference_record VARCHAR, division_record VARCHAR, l10 VARCHAR,
    str_current_streak VARCHAR, points_pg DOUBLE, opp_points_pg DOUBLE, diff_points_pg DOUBLE`

  it('reads the NBA’s file, trimming what it pads', async () => {
    await addSchedule()
    await db.exec(`CREATE TABLE src_nba_standings (${COLUMNS})`)
    await db.exec(`INSERT INTO src_nba_standings VALUES
      (${BOS}, 2026, 'Boston', 'Celtics', 'East', 'Atlantic', 2, 1, 56, 26, 0.683, 4, 0, '30-11',
       '26-15', '36-16  ', '10-6', '8-2', 'W 2', 114.9, 107.2, 7.7)`)
    await expect(readStandings(db, 2026)).resolves.toEqual([
      {
        teamId: String(BOS),
        code: 'BOS',
        name: 'Boston Celtics',
        conference: 'East',
        division: 'Atlantic',
        conferenceRank: 2,
        divisionRank: 1,
        wins: 56,
        losses: 26,
        winPct: 0.683,
        conferenceGamesBack: 4,
        divisionGamesBack: 0,
        home: '30-11',
        road: '26-15',
        conferenceRecord: '36-16',
        divisionRecord: '10-6',
        last10: '8-2',
        streak: 'W 2',
        pointsPerGame: 114.9,
        allowedPerGame: 107.2,
        differential: 7.7
      }
    ])
  })

  it('falls back to the dashboards’ file for the season only it reaches', async () => {
    await addSchedule()
    await db.exec(`CREATE TABLE src_nba_standings (${COLUMNS})`)
    await db.exec(`CREATE TABLE src_dash_standings (${COLUMNS})`)
    await db.exec(`INSERT INTO src_dash_standings VALUES
      (${BOS}, 1996, 'Boston', 'Celtics', 'East', 'Atlantic', 11, 5, 33, 49, 0.402, 39, 27, '18-23',
       '15-26', '22-32', '10-18', NULL, NULL, 107.0, 110.0, -3.0)`)
    const rows = await readStandings(db, 1996)
    expect(rows[0]).toMatchObject({ wins: 33, code: null, last10: null, streak: null })
  })

  it('reads a record that only repeats the overall one, on every team, as not published', async () => {
    await addSchedule()
    await db.exec(`CREATE TABLE src_nba_standings (team_id BIGINT, season INTEGER, wins BIGINT,
      losses BIGINT, record VARCHAR, conference_record VARCHAR, division_record VARCHAR)`)
    await db.exec(`INSERT INTO src_nba_standings VALUES
      (${BOS}, 2004, 36, 46, '36-46', '36-46', '36-46'),
      (${OKC}, 2004, 37, 45, '37-45', '37-45', '37-45'),
      (${BOS}, 2027, 8, 1, '8-1', '8-1', '2-0'),
      (${OKC}, 2027, 6, 2, '6-2', '5-2', '3-1')`)
    expect((await readStandings(db, 2004))[0]).toMatchObject({
      conferenceRecord: null,
      divisionRecord: null
    })
    // Early in a season a team can truly have played only its conference.
    const now = await readStandings(db, 2027)
    expect(now.map((r) => r.conferenceRecord).sort()).toEqual(['5-2', '8-1'])
  })

  it('is empty before they start, and with no file loaded', async () => {
    await expect(readStandings(db, 2026)).resolves.toEqual([])
    await db.exec(`CREATE TABLE src_nba_standings (${COLUMNS})`)
    await addSchedule()
    await expect(readStandings(db, 1994)).resolves.toEqual([])
  })

  it('reads a column the source has dropped as NULL, and does not fail', async () => {
    await addSchedule()
    await db.exec(`CREATE TABLE src_nba_standings (team_id BIGINT, season INTEGER, wins BIGINT,
      losses BIGINT, team_city VARCHAR, team_name VARCHAR)`)
    await db.exec(`INSERT INTO src_nba_standings VALUES (${BOS}, 2026, 1, 2, 'Boston', 'Celtics')`)
    const rows = await readStandings(db, 2026)
    expect(rows[0]).toMatchObject({ wins: 1, losses: 2, streak: null, conferenceGamesBack: null })
  })
})

describe('a player’s matchups', () => {
  /** A pair's row: the counts are the minutes over ten, so each pair's line is plain to check. */
  const pair = (off: number, def: number, minutes: number, season = 2026): string =>
    `(${season}, ${off}, ${def}, 3, ${minutes}, ${minutes * 5}, ${minutes / 10}, ${minutes},
      1, 2, 0, 1, 0, 0, 1, 0, 0, 0)`

  beforeEach(async () => {
    await db.exec('CREATE TABLE IF NOT EXISTS player (player_id BIGINT, name VARCHAR)')
    await db.exec(`INSERT INTO player VALUES (2544, 'LeBron James'), (203999, 'Nikola Jokić')`)
    // LeBron James guarding two players and guarded by one; a pair of 2024-25 and one between two
    // others stay out. Player 77 is in no other table.
    await db.exec(`INSERT INTO pub_matchup_pairs VALUES
      ${pair(203999, 2544, 30)}, ${pair(77, 2544, 50)}, ${pair(2544, 203999, 20)},
      ${pair(203999, 2544, 99, 2025)}, ${pair(77, 203999, 40)}`)
  })

  it('lists who they guarded and who guarded them, longest first', async () => {
    const m = await readMatchups(db, '2544', 2026)
    expect(m.guarded.map((p) => [p.id, p.name, p.minutes])).toEqual([
      ['77', 'Player 77', 50],
      ['203999', 'Nikola Jokić', 30]
    ])
    expect(m.guardedBy).toEqual([
      {
        id: '203999',
        name: 'Nikola Jokić',
        games: 3,
        minutes: 20,
        partialPoss: 100,
        pts: 2,
        fgm: 1,
        fga: 2,
        fg3m: 0,
        fg3a: 1,
        ftm: 0,
        fta: 0,
        ast: 1,
        tov: 0,
        blk: 0
      }
    ])
  })

  it('is empty in a season without the pair file, and for an id that is not one', async () => {
    const none = { guarded: [], guardedBy: [], source: 'season' }
    await expect(readMatchups(db, '2544', 2017)).resolves.toEqual(none)
    await expect(readMatchups(db, 'x; DROP', 2026)).resolves.toEqual(none)
  })
})

describe('a team’s lineups', () => {
  /** A unit of the table: the group columns are the ones the read asks for. */
  const unit = (
    team: number,
    ids: number[],
    minutes: number,
    extra = '',
    season = 2026,
    type = 'regular'
  ): string =>
    `INSERT INTO pub_lineups (season, game_type, team_id, p1, p2, p3, p4, p5, names, games, minutes,
       fgm, fga, w, possessions${extra ? ', adv_off_rating' : ''})
     VALUES (${season}, '${type}', ${team}, ${ids.join(', ')}, 'A - B - C - D - E', 5, ${minutes},
       ${minutes}, ${minutes * 2}, 3, 100${extra ? `, ${extra}` : ''})`

  beforeEach(async () => {
    await db.exec('CREATE TABLE IF NOT EXISTS player (player_id BIGINT, name VARCHAR)')
    await db.exec(`INSERT INTO player VALUES (1, 'Jayson Tatum'), (2, 'Jaylen Brown'),
      (3, 'Derrick White'), (4, 'Jrue Holiday')`)
    await db.exec(unit(BOS, [1, 2, 3, 4, 5], 50))
    await db.exec(unit(BOS, [1, 2, 3, 4, 6], 80, '121.5'))
    await db.exec(unit(BOS, [1, 2, 3, 4, 5], 10, '', 2026, 'playoffs'))
    await db.exec(unit(OKC, [1, 2, 3, 4, 7], 400))
    await db.exec(unit(BOS, [1, 2, 3, 4, 5], 600, '', 2025))
  })

  it('lists a team’s units for a season and type, most minutes first, with the group’s columns', async () => {
    const r = await readLineups(db, String(BOS), 2026, 'regular', 'base')
    expect(r.units.map((u) => [u.players.at(-1)?.id, u.minutes])).toEqual([
      ['6', 80],
      ['5', 50]
    ])
    expect(r.units[0]).toMatchObject({
      games: 5,
      values: { fgm: 80, fga: 160, w: 3, possessions: 100 }
    })
    // The advanced group asks for its own columns, and the base ones stay out.
    const adv = await readLineups(db, String(BOS), 2026, 'regular', 'advanced')
    expect(adv.units[0].values).toMatchObject({ adv_off_rating: 121.5, possessions: 100 })
    expect(adv.units[0].values.fgm).toBeUndefined()
    expect(adv.units[1].values.adv_off_rating).toBeNull()
  })

  it('names the players from the player table, and from the NBA’s own file for one it lacks', async () => {
    const [top] = (await readLineups(db, String(BOS), 2026, 'regular', 'base')).units
    expect(top.players.map((p) => p.name)).toEqual([
      'Jayson Tatum',
      'Jaylen Brown',
      'Derrick White',
      'Jrue Holiday',
      'E'
    ])
  })

  it('reads the playoffs apart, and gives no floor when the league lists every unit', async () => {
    const r = await readLineups(db, String(BOS), 2026, 'playoffs', 'base')
    expect(r.units.map((u) => u.minutes)).toEqual([10])
    const regular = await readLineups(db, String(OKC), 2026, 'regular', 'base')
    expect(regular.floorMinutes).toBeNull()
    // A file built before the smaller groups has no size column: its units are five-man.
    expect(regular.sizes).toEqual([5])
    expect((await readLineups(db, String(OKC), 2026, 'regular', 'base', 2)).units).toEqual([])
  })

  it('says where the league’s list floors once its file reached 2,000 units', async () => {
    await db.exec(`INSERT INTO pub_lineups (season, game_type, team_id, p1, p2, p3, p4, p5, games,
        minutes, fgm)
      SELECT 2026, 'regular', 1610612700 + i % 30, i, i + 1, i + 2, i + 3, i + 4, 1, 100 + i, 1
      FROM range(1997) t(i)`)
    // With the three regular-season units above, 2,000 the base file lists: the fewest minutes is
    // BOS's 50.
    expect((await readLineups(db, String(OKC), 2026, 'regular', 'base')).floorMinutes).toBe(50)
  })

  it('reads the groups of a size, their players NULL past the size', async () => {
    await db.exec('ALTER TABLE pub_lineups ADD COLUMN size INTEGER')
    await db.exec(`INSERT INTO pub_lineups (season, game_type, team_id, size, p1, p2, names, games,
        minutes, fgm, fga) VALUES
      (2026, 'regular', ${BOS}, 2, 1, 2, 'J. Tatum - J. Brown', 6, 300, 90, 180),
      (2026, 'regular', ${BOS}, 2, 1, 9, 'J. Tatum - Z. Nine', 2, 20, 4, 9)`)
    await db.exec(`INSERT INTO pub_lineups (season, game_type, team_id, size, p1, p2, p3, names,
        games, minutes, fgm, fga) VALUES (2026, 'regular', ${BOS}, 3, 1, 2, 3, NULL, 5, 200, 60, 120)`)
    const pairs = await readLineups(db, String(BOS), 2026, 'regular', 'base', 2)
    expect(pairs.sizes).toEqual([5, 3, 2])
    expect(pairs.units.map((u) => u.players.map((p) => p.name))).toEqual([
      ['Jayson Tatum', 'Jaylen Brown'],
      // The player table does not know 9: the name is the NBA's own, from the file's two.
      ['Jayson Tatum', 'Z. Nine']
    ])
    expect(pairs.units[0]).toMatchObject({ games: 6, minutes: 300, values: { fgm: 90, fga: 180 } })
    // Rows written before the size column (the five-man ones above) read as five.
    const fives = await readLineups(db, String(BOS), 2026, 'regular', 'base', 5)
    expect(fives.units.map((u) => u.players.length)).toEqual([5, 5])
    const threes = await readLineups(db, String(BOS), 2026, 'regular', 'base', 3)
    expect(threes.units[0].players.map((p) => p.id)).toEqual(['1', '2', '3'])
    // Not a size the NBA publishes.
    expect((await readLineups(db, String(BOS), 2026, 'regular', 'base', 6)).units).toEqual([])
  })

  it('is empty for a team with no units, a season without them, and anything that is not an id', async () => {
    const none = { units: [], floorMinutes: null, sizes: [] }
    await expect(readLineups(db, '99', 2026, 'regular', 'base')).resolves.toEqual(none)
    await expect(readLineups(db, String(BOS), 2007, 'regular', 'base')).resolves.toEqual(none)
    await expect(readLineups(db, 'x; DROP', 2026, 'regular', 'base')).resolves.toEqual(none)
    await expect(readLineups(db, String(BOS), 2026, 'play-in', 'base')).resolves.toEqual(none)
  })
})

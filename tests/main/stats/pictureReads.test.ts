import { beforeEach, describe, expect, it } from 'vitest'
import type { StatsDb } from '@main/stats/db'
import { readPictureAddresses } from '@main/stats/pictureReads'
import { openTestDb } from '../../fixtures/stats'

let db: StatsDb

/**
 * ESPN's tables as the four leagues' files hold them, cut to the columns read: a team's ESPN id by
 * season in `team`, logos in the team boxes and standings, headshots in the player core and boxes.
 */
beforeEach(async () => {
  db = await openTestDb()
  await db.exec(`
    CREATE TABLE team (season INTEGER, team_id BIGINT, espn_team_id INTEGER, code VARCHAR);
    INSERT INTO team VALUES
      (2026, 1610612760, 25, 'OKC'), (2027, 1610612760, 25, 'OKC'),
      (2008, 1610612799, 99, 'SEA'),
      (2027, 1610612747, 13, 'LAL'),
      (2027, 1610612700, NULL, 'XXX');
    CREATE TABLE src_espn_team_box (season INTEGER, team_id INTEGER, team_logo VARCHAR);
    INSERT INTO src_espn_team_box VALUES
      (2026, 25, 'https://a.espncdn.com/i/teamlogos/nba/500/okc-old.png'),
      (2027, 25, 'https://a.espncdn.com/i/teamlogos/nba/500/okc.png'),
      (2008, 99, NULL),
      (2027, 13, '');
    CREATE TABLE src_espn_standings (season INTEGER, team_id INTEGER, team_logo VARCHAR);
    INSERT INTO src_espn_standings VALUES
      (2027, 13, 'https://a.espncdn.com/i/teamlogos/nba/500/lal.png'),
      (2027, 25, 'https://a.espncdn.com/i/teamlogos/nba/500/okc-standings.png');
    CREATE TABLE player_ids (espn_athlete_id BIGINT, player_id VARCHAR, method VARCHAR);
    INSERT INTO player_ids VALUES (4278073, 1628983, 'crosswalk'), (77, -77, 'espn only'), (5, 76001, 'name');
    CREATE TABLE src_espn_player_core (season INTEGER, athlete_id BIGINT, headshot_href VARCHAR);
    INSERT INTO src_espn_player_core VALUES
      (2027, 4278073, 'https://a.espncdn.com/i/headshots/nba/players/full/4278073.png'),
      (2027, 5, NULL);
    CREATE TABLE src_espn_player_box (season INTEGER, athlete_id BIGINT, athlete_headshot_href VARCHAR);
    INSERT INTO src_espn_player_box VALUES
      (2020, 77, 'https://a.espncdn.com/i/headshots/nba/players/full/77.png'),
      (2020, 5, NULL);
    -- The rosters keep the athlete id as text.
    CREATE TABLE src_espn_rosters (season INTEGER, athlete_id VARCHAR, headshot_href VARCHAR);
    INSERT INTO src_espn_rosters VALUES (2021, '77', 'https://a.espncdn.com/i/headshots/nba/players/full/77-roster.png');
  `)
})

const byId = (rows: { id: string; url: string }[]): Record<string, string> =>
  Object.fromEntries(rows.map((r) => [r.id, r.url]))

describe('the addresses of logos and headshots (D57)', () => {
  it('reads a team’s logo through its ESPN id, the latest season’s first, a team box before standings', async () => {
    const rows = await readPictureAddresses(db, 'team', [
      '1610612760',
      '1610612747',
      '1610612799',
      '1610612700'
    ])
    expect(byId(rows)).toEqual({
      '1610612760': 'https://a.espncdn.com/i/teamlogos/nba/500/okc.png',
      // The box has an empty address; the standings carry it.
      '1610612747': 'https://a.espncdn.com/i/teamlogos/nba/500/lal.png'
    })
  })

  it('reads every team of the latest season when asked for all', async () => {
    const rows = await readPictureAddresses(db, 'team', null)
    expect(Object.keys(byId(rows)).sort()).toEqual(['1610612747', '1610612760'])
  })

  it('reads a player’s headshot through player_ids, an ESPN-only player’s too', async () => {
    const rows = await readPictureAddresses(db, 'player', ['1628983', '-77', '76001', '1'])
    expect(byId(rows)).toEqual({
      '1628983': 'https://a.espncdn.com/i/headshots/nba/players/full/4278073.png',
      '-77': 'https://a.espncdn.com/i/headshots/nba/players/full/77-roster.png'
    })
    expect(await readPictureAddresses(db, 'player', null)).toEqual([])
  })

  it('lets no text that is not an id reach the SQL', async () => {
    expect(await readPictureAddresses(db, 'team', ['1 OR 1=1', 'x'])).toEqual([])
  })

  it('reads nothing from a file without the tables', async () => {
    const empty = await openTestDb()
    expect(await readPictureAddresses(empty, 'team', ['1'])).toEqual([])
    expect(await readPictureAddresses(empty, 'player', ['1'])).toEqual([])
  })
})

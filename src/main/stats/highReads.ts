import { GAME_COUNTS } from '@shared/stats/highs'
import type {
  GameType,
  StatsCareerStart,
  StatsGameGap,
  StatsPlayerGame,
  StatsPlayerGames
} from '@shared/stats/types'
import type { StatsDb } from './db'
import { BUILT_AT_NEXT_REFRESH } from './engine/compile'

type Columns = Map<string, Set<string>>

/** The columns of each table the reads ask for, in one query: a table or column the file lacks reads as none. */
async function columnsOf(db: StatsDb): Promise<Columns> {
  const rows = await db.all<{ t: string; name: string }>(
    `SELECT table_name AS t, column_name AS name FROM duckdb_columns()
     WHERE schema_name = 'main'
       AND table_name IN ('player_game', 'player_attributes', 'player_season_attributes', 'game', 'team')`
  )
  const out: Columns = new Map()
  for (const r of rows) {
    const set = out.get(r.t) ?? new Set<string>()
    set.add(r.name)
    out.set(r.t, set)
  }
  return out
}
const has = (cols: Columns, table: string, ...names: string[]): boolean =>
  names.every((n) => cols.get(table)?.has(n) ?? false)

/**
 * The draft year the attributes give the player, null for an undrafted player or a file without the
 * table. `player_attributes` holds one row per player, its draft the latest that lists them
 * (`attributes.ts`); a player who has played cannot be drafted again, so a later draft hides no game
 * before it.
 */
async function readDraftYear(db: StatsDb, cols: Columns, player: string): Promise<number | null> {
  if (!has(cols, 'player_attributes', 'player_id', 'draft_year')) return null
  const row = await db.get<{ year: number | null }>(
    'SELECT max(draft_year)::INTEGER AS year FROM player_attributes WHERE player_id = TRY_CAST(? AS BIGINT)',
    [player]
  )
  return row?.year ?? null
}

const NO_START: StatsCareerStart = {
  draftYear: null,
  firstSeason: null,
  experience: null,
  class: null,
  divisionI: null,
  rosteredBefore: null
}

/**
 * What the data publishes about where a player's career in the league began, for the marks (T1908):
 * their first season with a counted game, the roster's experience and the college class in it, and
 * whether every team they played for that season was Division I (the colleges' `team.division_i`; a
 * team with no row, or no team, counts as not), and whether a roster lists them in an earlier season
 * (on a roster, injured, before their first game here). Each null where the file has no such column
 * or row. The draft year is read apart (`readDraftYear`).
 */
async function readCareerStart(
  db: StatsDb,
  cols: Columns,
  player: string
): Promise<Omit<StatsCareerStart, 'draftYear'>> {
  const attrs = has(cols, 'player_season_attributes', 'player_id', 'season')
  const seasonal = (c: string, type: string): string =>
    attrs && has(cols, 'player_season_attributes', c) ? `s.${c}::${type}` : `NULL::${type}`
  const teams = has(cols, 'team', 'team_id', 'season', 'division_i')
  const row = await db.get<{
    season: number | null
    experience: number | null
    class: string | null
    division_i: boolean | null
    rostered: boolean | null
  }>(
    `WITH f AS (SELECT min(season) AS season FROM player_game
                WHERE player_id = TRY_CAST(? AS BIGINT) AND game_type NOT IN ('all-star', 'preseason'))
     SELECT f.season, ${seasonal('experience', 'INTEGER')} AS experience,
            ${seasonal('class', 'VARCHAR')} AS class,
            ${
              teams
                ? `(SELECT bool_and(coalesce(t.division_i, false)) FROM player_game p
                    LEFT JOIN team t ON t.team_id = p.team_id AND t.season = p.season
                    WHERE p.player_id = TRY_CAST(? AS BIGINT) AND p.season = f.season)`
                : 'NULL::BOOLEAN'
            } AS division_i,
            ${
              attrs
                ? `EXISTS (SELECT 1 FROM player_season_attributes b
                    WHERE b.player_id = TRY_CAST(? AS BIGINT) AND b.season < f.season)`
                : 'NULL::BOOLEAN'
            } AS rostered
     FROM f ${attrs ? 'LEFT JOIN player_season_attributes s ON s.player_id = TRY_CAST(? AS BIGINT) AND s.season = f.season' : ''}
     LIMIT 1`,
    [player, ...(teams ? [player] : []), ...(attrs ? [player, player] : [])]
  )
  return {
    firstSeason: row?.season == null ? null : Number(row.season),
    experience: row?.experience ?? null,
    class: row?.class ?? null,
    divisionI: row?.division_i ?? null,
    rosteredBefore: row?.rostered ?? null
  }
}

/**
 * The played games of the player's teams, in the seasons they played for them, in which that team
 * has no box-score line (the data's gaps, `docs/reference/nba-data-sources.md`): the player may have
 * played, so no game after one can be called above every earlier game. A forfeit (`forfeit_winner_id`:
 * the WNBA's 2018 game, the colleges') is no game a player could appear in, so it is none. A file
 * whose `game` cannot say (no table, or a column missing) gives null: the gaps are unknown, and
 * nothing is marked.
 */
async function readGaps(
  db: StatsDb,
  cols: Columns,
  player: string
): Promise<StatsGameGap[] | null> {
  if (!has(cols, 'game', 'played', 'home_team_id', 'away_team_id', 'game_date')) return null
  const forfeit = has(cols, 'game', 'forfeit_winner_id') ? 'AND g.forfeit_winner_id IS NULL' : ''
  const rows = await db.all<{ date: string; season: number; game_type: string }>(
    `WITH stints AS (SELECT DISTINCT team_id, season FROM player_game WHERE player_id = TRY_CAST(? AS BIGINT))
     SELECT DISTINCT strftime(g.game_date, '%Y-%m-%d') AS date, g.season, g.game_type
     FROM game g JOIN stints st ON st.season = g.season AND st.team_id IN (g.home_team_id, g.away_team_id)
     WHERE g.played ${forfeit}
       AND NOT EXISTS (SELECT 1 FROM player_game p WHERE p.game_id = g.game_id AND p.team_id = st.team_id)
     ORDER BY 1`,
    [player]
  )
  return rows.map((r) => ({
    date: r.date,
    season: Number(r.season),
    gameType: r.game_type as GameType
  }))
}

/**
 * Every game a player has a box-score line in, oldest first, with the counts their highs, streaks and
 * threshold games are worked out from (`@shared/stats/highs`, Plan T1703.3): a read of `player_game`,
 * nothing stored. A count the line lacks is null. Two games of one day stand in the order of their ids.
 * A file without the table answers no games and the engine's reason, never an error (#145).
 */
export async function readPlayerGames(db: StatsDb, player: string): Promise<StatsPlayerGames> {
  const cols = await columnsOf(db)
  const held = cols.get('player_game') ?? new Set<string>()
  if (!held.has('player_id')) {
    return {
      playerId: player,
      games: [],
      draftYear: null,
      start: NO_START,
      gaps: null,
      reason: BUILT_AT_NEXT_REFRESH
    }
  }
  const counts = GAME_COUNTS.map((c) => (held.has(c) ? `p.${c}::INTEGER` : 'NULL::INTEGER'))
  const rows = await db.all<{
    game_id: string
    date: string
    season: number
    game_type: string
    team: string | null
    opponent_id: string | null
    opponent: string | null
    home: boolean | null
    won: boolean | null
    counts: (number | null)[]
  }>(
    `SELECT p.game_id, strftime(p.game_date, '%Y-%m-%d') AS date, p.season, p.game_type,
            t.code AS team, p.opponent_id::VARCHAR AS opponent_id, o.code AS opponent, p.home,
            CASE WHEN p.wins = 1 THEN true WHEN p.losses = 1 THEN false END AS won,
            [${counts.join(', ')}] AS counts
     FROM player_game p
     LEFT JOIN team t ON t.team_id = p.team_id AND t.season = p.season
     LEFT JOIN team o ON o.team_id = p.opponent_id AND o.season = p.season
     WHERE p.player_id = TRY_CAST(? AS BIGINT)
     ORDER BY p.game_date, p.game_id`,
    [player]
  )
  // In turn, on the one connection: one read failing closes it, which must not cut another short.
  const draftYear = await readDraftYear(db, cols, player)
  const start = await readCareerStart(db, cols, player)
  const gaps = await readGaps(db, cols, player)
  const games: StatsPlayerGame[] = rows.map((r) => ({
    gameId: r.game_id,
    date: r.date,
    season: Number(r.season),
    gameType: r.game_type as GameType,
    team: r.team,
    opponentId: r.opponent_id,
    opponent: r.opponent,
    home: r.home,
    won: r.won,
    counts: r.counts.map((x) => (x === null ? null : Number(x)))
  }))
  return { playerId: player, games, draftYear, start: { draftYear, ...start }, gaps, reason: null }
}

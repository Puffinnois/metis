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

/** The year the draft lists the player in, from the attributes; null in a file without the table. */
async function readDraftYear(db: StatsDb, player: string): Promise<number | null> {
  const has = await db.get(
    "SELECT 1 AS yes FROM duckdb_columns() WHERE schema_name = 'main' AND table_name = 'player_attributes' AND column_name = 'draft_year'"
  )
  if (!has) return null
  const row = await db.get<{ year: number | null }>(
    'SELECT max(draft_year)::INTEGER AS year FROM player_attributes WHERE player_id = TRY_CAST(? AS BIGINT)',
    [player]
  )
  return row?.year ?? null
}

const NO_START: StatsCareerStart = { firstDraft: null, experience: null, class: null }

/** Whether `table` has each of `columns` in the file: a source the file lacks reads as none. */
async function columnsOf(db: StatsDb, table: string): Promise<Set<string>> {
  const rows = await db.all<{ name: string }>(
    "SELECT column_name AS name FROM duckdb_columns() WHERE schema_name = 'main' AND table_name = ?",
    [table]
  )
  return new Set(rows.map((r) => r.name))
}

/**
 * What the data publishes about where a player's career in the league began, for the marks (T1908):
 * the earliest draft year listed (a player drafted twice was eligible from the first), and the
 * roster's experience and the college class in their first season with a counted game. Each null
 * where the file has no such column or row.
 */
async function readCareerStart(db: StatsDb, player: string): Promise<StatsCareerStart> {
  const attrs = await columnsOf(db, 'player_attributes')
  const draft = attrs.has('draft_year')
    ? await db.get<{ year: number | null }>(
        'SELECT min(draft_year)::INTEGER AS year FROM player_attributes WHERE player_id = TRY_CAST(? AS BIGINT)',
        [player]
      )
    : null
  const seasonal = await columnsOf(db, 'player_season_attributes')
  const pick = (c: string, type: string): string =>
    seasonal.has(c) ? `s.${c}::${type}` : `NULL::${type}`
  const first = seasonal.has('player_id')
    ? await db.get<{ experience: number | null; class: string | null }>(
        `SELECT ${pick('experience', 'INTEGER')} AS experience, ${pick('class', 'VARCHAR')} AS class
         FROM player_season_attributes s
         WHERE s.player_id = TRY_CAST(? AS BIGINT)
           AND s.season = (SELECT min(season) FROM player_game WHERE player_id = TRY_CAST(? AS BIGINT)
                           AND game_type NOT IN ('all-star', 'preseason'))
         LIMIT 1`,
        [player, player]
      )
    : null
  return {
    firstDraft: draft?.year ?? null,
    experience: first?.experience ?? null,
    class: first?.class ?? null
  }
}

/**
 * The played games of the player's teams, in the seasons they played for them, in which that team
 * has no box-score line (the data's gaps, `docs/reference/nba-data-sources.md`): the player may have
 * played, so no game after one can be called above every earlier game. A file without `game` has none.
 */
async function readGaps(db: StatsDb, player: string): Promise<StatsGameGap[]> {
  const game = await columnsOf(db, 'game')
  if (!['played', 'home_team_id', 'away_team_id', 'game_date'].every((c) => game.has(c))) return []
  const rows = await db.all<{ date: string; season: number; game_type: string }>(
    `WITH stints AS (SELECT DISTINCT team_id, season FROM player_game WHERE player_id = TRY_CAST(? AS BIGINT))
     SELECT DISTINCT strftime(g.game_date, '%Y-%m-%d') AS date, g.season, g.game_type
     FROM game g JOIN stints st ON st.season = g.season AND st.team_id IN (g.home_team_id, g.away_team_id)
     WHERE g.played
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
  const held = new Set(
    (
      await db.all<{ name: string }>(
        "SELECT column_name AS name FROM duckdb_columns() WHERE schema_name = 'main' AND table_name = 'player_game'"
      )
    ).map((r) => r.name)
  )
  if (!held.has('player_id')) {
    return {
      playerId: player,
      games: [],
      draftYear: null,
      start: NO_START,
      gaps: [],
      reason: BUILT_AT_NEXT_REFRESH
    }
  }
  const draftYear = await readDraftYear(db, player)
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
  const [start, gaps] = [await readCareerStart(db, player), await readGaps(db, player)]
  return { playerId: player, games, draftYear, start, gaps, reason: null }
}

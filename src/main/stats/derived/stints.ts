import { elapsedSql, type League } from '@shared/leagues'
import type { PlayBuilder } from './playBuilders'
import { playsRecipe } from './playsRecipe'
import { stretchesCtes } from './splits'
import { noRowsSql, type Have } from './sql'

/**
 * A player's stints in a game (audit entry 385): the times they came onto the floor, and how long they
 * stayed. Counts only, so any group of games adds up: how many, their time and the longest, the two
 * times in tenths of a second (`playDetail.ts` keeps its times the same way).
 *
 * - **Where they come from.** The NBA and the WNBA: the splits' stretches (`stretchesCtes`), which are
 *   the substitutions and the ten at each period's first play. The colleges: the feed's own "Enters
 *   Game" and "Leaves Game" rows, which give a player's time nearer the box score than the ten on the
 *   floor at each play does (within a minute on 92.7 to 98.9 % of player-games a season, against 88.2 to
 *   95.0 %, `ncaa-agreement.md`, "Stints"). A player whose first row is a leave was on at the tip; one
 *   with no row at all is on for the whole game if the box score has them for all of it but a minute, and
 *   has no stint otherwise. The first of two entering rows and the second of two leaving rows are read as
 *   nothing, since the one between is missing.
 * - **A stint is a stay.** Times are from the tip-off by the league's own period lengths in that season,
 *   and a player's stays that touch or overlap are one stint: a player who ends a period and starts the
 *   next has not come off, and one taken off and put back at the same moment has not either. A stay of no
 *   time is not one.
 * - **Overlaps** are stretches of the professional leagues where the feed takes a player off twice with
 *   no substitution between them it can name, so the second is read from the period's start. Merged, the
 *   player is on from there.
 * - **An All-Star game has no row.** Its clock runs past a period's length in the games that play to a
 *   score, so a stretch can run backwards (192 of the NBA's, in 13 games), and nothing reads them.
 */

export const PLAYER_STINTS = 'player_stints'

type Columns = ReadonlyArray<readonly [string, string]>

const KEYS: Columns = [
  ['season', 'INTEGER'],
  ['game_type', 'VARCHAR'],
  ['game_id', 'VARCHAR'],
  ['game_date', 'DATE'],
  ['team_id', 'BIGINT'],
  ['player_id', 'BIGINT']
]

/** What the engine sums. `stint_games` is 1 a row, so a mean over the games with a row can be told. */
export const PLAYER_STINTS_COMPONENTS: readonly string[] = [
  'stint_n',
  'stint_time',
  'stint_longest',
  'stint_games'
]

export const PLAYER_STINTS_COLUMNS: Columns = [
  ...KEYS,
  ['stint_n', 'UTINYINT'],
  ['stint_time', 'USMALLINT'],
  ['stint_longest', 'USMALLINT'],
  ['stint_games', 'UTINYINT']
]

/** The table, empty, for a database the build has not reached: a read gets no rows. */
export const stintsBootstrap = (): string[] => [
  `CREATE TABLE IF NOT EXISTS ${PLAYER_STINTS} (${PLAYER_STINTS_COLUMNS.map(([n, t]) => `${n} ${t}`).join(', ')})`
]

/** What a season's rows need; without one of them the season reads no rows. */
const NEEDS = ['play_nba', 'game', 'player', 'player_game']

const college = (league: League): boolean => playsRecipe(league).builders === 'college'

/** A player with no substitution is on for the game if the box score says so, but for a minute. */
const WHOLE_GAME = 60

/**
 * A season's stays in the colleges, `[t0, t1]` from the tip-off, from the feed's substitution rows. The
 * end of a stay nothing closes is the end of the last period played.
 */
function collegeStaysCtes(season: number, league: League): string {
  const at = (period: string, clock: string): string =>
    elapsedSql(league, String(season), period, clock)
  return `sb_ends AS (
      SELECT game_id, max(${at('period', '0')}) AS t1 FROM play_nba
      WHERE season = ${season} AND period IS NOT NULL GROUP BY 1
    ), sb_rows AS (
      SELECT game_id, team_id, player_id, seq, ${at('period', 'clock')} AS t,
             action LIKE '%Enters Game' AS came
      FROM play_nba
      WHERE season = ${season} AND kind = 'substitution' AND player_id IS NOT NULL
        AND team_id IS NOT NULL AND period IS NOT NULL AND clock IS NOT NULL
        AND (action LIKE '%Enters Game' OR action LIKE '%Leaves Game')
    ), sb_pairs AS (
      SELECT *, lag(came) OVER w AS before, lead(t) OVER w AS next_t, lead(came) OVER w AS next_came
      FROM sb_rows WINDOW w AS (PARTITION BY game_id, player_id ORDER BY seq)
    ), sb_stays AS (
      SELECT game_id, team_id, player_id, 0.0::DOUBLE AS t0, t::DOUBLE AS t1
      FROM sb_pairs WHERE NOT came AND before IS NULL
      UNION ALL
      SELECT p.game_id, p.team_id, p.player_id, p.t::DOUBLE,
             coalesce(p.next_t, e.t1)::DOUBLE
      FROM sb_pairs p JOIN sb_ends e ON e.game_id = p.game_id
      WHERE p.came AND (p.next_came IS NULL OR NOT p.next_came)
      UNION ALL
      SELECT b.game_id, b.team_id, b.player_id, 0.0::DOUBLE, e.t1::DOUBLE
      FROM player_game b JOIN sb_ends e ON e.game_id = b.game_id
      WHERE b.season = ${season} AND b.seconds >= e.t1 - ${WHOLE_GAME}
        AND NOT EXISTS (SELECT 1 FROM sb_rows r WHERE r.game_id = b.game_id AND r.player_id = b.player_id)
    )`
}

/** A season's stays in the professional leagues, from the splits' stretches. */
function proStaysCtes(have: Have, season: number, league: League): string {
  const at = (clock: string): string => elapsedSql(league, String(season), 'x.period', clock)
  return `${stretchesCtes(have, season, league)}, sb_stays AS (
      SELECT x.game_id, x.team_id, x.player_id, ${at('x.hi')}::DOUBLE AS t0, ${at('x.lo')}::DOUBLE AS t1
      FROM split_stints x WHERE x.player_id IS NOT NULL
    )`
}

export function playerStintsSql(have: Have, season: number, league: League): string {
  const s = Number(season)
  if (!NEEDS.every((t) => have.tables.has(t))) return noRowsSql(PLAYER_STINTS_COLUMNS)
  return `WITH ${college(league) ? collegeStaysCtes(s, league) : proStaysCtes(have, s, league)},
    stint_on AS (
      SELECT x.* FROM sb_stays x JOIN game g ON g.game_id = x.game_id AND g.season = ${s}
      WHERE g.game_type IS DISTINCT FROM 'all-star' AND x.t1 > x.t0
    ), stint_new AS (
      -- A new stint starts past every moment already held: gaps of no time are not gaps.
      SELECT *, CASE WHEN t0 <= max(t1) OVER w THEN 0 ELSE 1 END AS fresh
      FROM stint_on
      WINDOW w AS (PARTITION BY game_id, team_id, player_id ORDER BY t0, t1
                   ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING)
    ), stint_no AS (
      SELECT *, sum(fresh) OVER (PARTITION BY game_id, team_id, player_id ORDER BY t0, t1
                                 ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS k
      FROM stint_new
    ), stint_one AS (
      SELECT game_id, team_id, player_id, k, round((max(t1) - min(t0)) * 10) AS tenths
      FROM stint_no GROUP BY 1, 2, 3, 4
    )
    SELECT ${s} AS season, g.game_type, o.game_id, g.game_date, o.team_id, o.player_id,
           count(*)::UTINYINT AS stint_n, sum(o.tenths)::USMALLINT AS stint_time,
           max(o.tenths)::USMALLINT AS stint_longest, 1::UTINYINT AS stint_games
    FROM stint_one o JOIN game g ON g.game_id = o.game_id AND g.season = ${s}
    GROUP BY g.game_type, o.game_id, g.game_date, o.team_id, o.player_id`
}

export const STINT_BUILDERS: readonly PlayBuilder[] = [
  {
    table: PLAYER_STINTS,
    columns: PLAYER_STINTS_COLUMNS,
    select: playerStintsSql,
    reads: ['play_nba'],
    order: 'game_id, team_id, player_id'
  }
]

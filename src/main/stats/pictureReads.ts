import type { StatsPictureAddress } from '@shared/stats/types'
import type { StatsDb } from './db'
import { inspect } from './derived/sql'

/** The most ids one read looks up: a screen's rows, batched by the main process. */
export const PICTURE_IDS_MAX = 500

/**
 * Where each table ESPN publishes keeps a team's logo or a player's headshot (`image-disk-size.md`,
 * "The columns that carry URLs"): the id column, and the address column. Each is read only where the
 * file holds the table and both columns, so a source left out reads as no picture, never an error.
 */
const LOGO_SOURCES = [
  { table: 'src_espn_team_box', id: 'team_id', url: 'team_logo' },
  { table: 'src_espn_team_season', id: 'team_id', url: 'team_logo' },
  { table: 'src_espn_standings', id: 'team_id', url: 'team_logo' }
]
const HEADSHOT_SOURCES = [
  { table: 'src_espn_player_core', id: 'athlete_id', url: 'headshot_href' },
  { table: 'src_espn_player_box', id: 'athlete_id', url: 'athlete_headshot_href' },
  { table: 'src_espn_rosters', id: 'athlete_id', url: 'headshot_href' }
]

/** Only whole numbers reach the SQL: every league's team and player ids are integers. */
function cleanIds(ids: readonly string[]): string[] {
  return [...new Set(ids)].filter((id) => /^-?\d{1,20}$/.test(id)).slice(0, PICTURE_IDS_MAX)
}

/**
 * The addresses of the pictures named, as the loaded ESPN tables carry them (D57: never one built by
 * hand): a team's logo through its ESPN id in `team`, the latest season's address first; a player's
 * headshot through `player_ids`. `ids` null asks for every team of the latest season (the logos
 * fetched after a refresh). A team or player with no address is left out of the answer.
 */
export async function readPictureAddresses(
  db: StatsDb,
  kind: 'team' | 'player',
  ids: readonly string[] | null
): Promise<StatsPictureAddress[]> {
  const have = await inspect(db)
  const usable = (kind === 'team' ? LOGO_SOURCES : HEADSHOT_SOURCES).filter((s) => {
    const cols = have.columns.get(s.table)
    return cols?.has(s.id) && cols.has(s.url) && cols.has('season')
  })
  const map = kind === 'team' ? 'team' : 'player_ids'
  if (usable.length === 0 || !have.tables.has(map)) return []
  // Every team's logo can be asked for at once; players are always named.
  const wanted = ids === null ? (kind === 'team' ? null : []) : cleanIds(ids)
  if (wanted !== null && wanted.length === 0) return []
  // Compared as text: a league keeps its ids as integers or as text (the NBA's player ids are
  // text), and the quoted list holds only digits.
  const list = wanted?.map((id) => `'${id}'`).join(', ')
  const keys =
    kind === 'team'
      ? wanted === null
        ? `SELECT team_id AS id, TRY_CAST(espn_team_id AS BIGINT) AS espn FROM team
           WHERE espn_team_id IS NOT NULL AND season = (SELECT max(season) FROM team)`
        : `SELECT team_id AS id, TRY_CAST(arg_max(espn_team_id, season) AS BIGINT) AS espn FROM team
           WHERE espn_team_id IS NOT NULL AND CAST(team_id AS VARCHAR) IN (${list}) GROUP BY 1`
      : `SELECT player_id AS id, TRY_CAST(espn_athlete_id AS BIGINT) AS espn FROM player_ids
         WHERE CAST(player_id AS VARCHAR) IN (${list})`
  const urls = usable
    .map(
      (s, i) =>
        `SELECT TRY_CAST(${s.id} AS BIGINT) AS espn, season, ${i} AS pick, ${s.url} AS url FROM ${s.table}
         WHERE TRY_CAST(${s.id} AS BIGINT) IN (SELECT espn FROM keys) AND ${s.url} IS NOT NULL AND ${s.url} <> ''`
    )
    .join('\nUNION ALL ')
  // The latest season's address; within a season the first table listed above.
  const rows = await db.all<{ id: string | number | bigint; url: string }>(
    `WITH keys AS (${keys}), urls AS (${urls})
     SELECT CAST(k.id AS VARCHAR) AS id, arg_max(u.url, u.season * 10 - u.pick) AS url
     FROM keys k JOIN urls u ON u.espn = k.espn GROUP BY 1`
  )
  return rows.map((r) => ({ id: String(r.id), url: String(r.url) }))
}

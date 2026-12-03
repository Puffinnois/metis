#!/usr/bin/env node
// Reads every team's colours by season (`team_attributes`, D56) and every pairing of two teams in a
// game, from each league's file of a loaded folder, for the theme's measurements (T1902).
//
// usage: node scripts/team-colours.mjs <folder holding stats-<league>.duckdb> <out.json> [fixture.json]
// Build first with `npm run build`. Writes the whole read to out.json (teams by season, games by
// pairing), and, given a third path, the distinct colour pairs of each league: the checked-in
// fixture `tests/fixtures/team-colours.json` that the theme's test derives every team's theme from.
import { existsSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { openStatsWorker } from './lib/stats-worker.mjs'

const [folder, out, fixture] = process.argv.slice(2).map((p) => resolve(p))
if (!folder || !out) {
  console.error('usage: node scripts/team-colours.mjs <folder> <out.json> [fixture.json]')
  process.exit(2)
}

const LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw']
const whole = {}
const pairs = {}
for (const league of LEAGUES) {
  if (!existsSync(join(folder, `stats-${league}.duckdb`))) continue
  const { read, close } = openStatsWorker(folder, { league })
  const teams = await read(`SELECT team_id AS id, season, code, name, primary_colour AS p,
      alternate_colour AS a, division_i AS d1 FROM team_attributes ORDER BY team_id, season`)
  // Every game of every type between two teams, by pairing and season, as a page would show it.
  const games = await read(`SELECT season, home_team_id AS home, away_team_id AS away, count(*) AS n
      FROM game WHERE home_team_id IS NOT NULL AND away_team_id IS NOT NULL
      GROUP BY ALL ORDER BY ALL`)
  await close()
  whole[league] = { teams, games }
  const seen = new Set(teams.map((t) => `${t.p ?? ''}/${t.a ?? ''}`))
  pairs[league] = [...seen].sort().map((k) => k.split('/').map((v) => v || null))
  console.log(
    `${league}: ${teams.length} team-seasons, ${games.length} pairings, ${seen.size} colour pairs`
  )
}
writeFileSync(out, JSON.stringify(whole))
if (fixture) writeFileSync(fixture, JSON.stringify(pairs) + '\n')

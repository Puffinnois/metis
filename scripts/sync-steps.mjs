#!/usr/bin/env node
// Each league's steps of a refresh after a moment, from its file's sync log, read only: when each build step
// started and ended, its seconds and rows, and any step that did not end ok. How the Stage 17 gate read the
// order of the leagues' turns. A file the app holds open is skipped; close the app first.
// usage: node scripts/sync-steps.mjs <folder holding stats-<league>.duckdb> <ISO time, e.g. 2026-12-01T04:25>
import { DuckDBInstance } from '@duckdb/node-api'

const [folder, since] = process.argv.slice(2)
if (!folder || !since || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(since)) {
  console.error('usage: node scripts/sync-steps.mjs <folder> <ISO time>')
  process.exit(2)
}
const STEPS = ['identity', 'derived', 'attributes', 'published', 'plays', 'models']
for (const league of ['nba', 'wnba', 'ncaam', 'ncaaw']) {
  let instance
  try {
    instance = await DuckDBInstance.create(`${folder}/stats-${league}.duckdb`, {
      access_mode: 'READ_ONLY'
    })
  } catch {
    continue
  }
  const c = await instance.connect()
  const rows = (
    await c.runAndReadAll(
      `SELECT source, min(started_at) AS first, max(finished_at) AS last,
              round(sum(epoch(finished_at::TIMESTAMP - started_at::TIMESTAMP)))::INTEGER AS secs,
              sum(rows_written)::BIGINT AS rows, list(DISTINCT status) AS statuses
       FROM sync_log WHERE started_at >= $since AND source IN (${STEPS.map((s) => `'stats:${s}'`).join(', ')})
       GROUP BY 1 ORDER BY min(started_at)`,
      { since }
    )
  ).getRowObjectsJson()
  const bad = (
    await c.runAndReadAll(
      `SELECT source, status, left(coalesce(message, ''), 160) AS message FROM sync_log
       WHERE started_at >= $since AND status NOT IN ('ok', 'unchanged', 'not_published', 'skipped')`,
      { since }
    )
  ).getRowObjectsJson()
  console.log(`## ${league}`)
  for (const r of rows) console.log(JSON.stringify(r))
  for (const r of bad) console.log('  not ok:', JSON.stringify(r))
}

// Writes the Stage 17 gate's upgrade steps (Plan, Stage 17 gate): node scripts/stage17-make-steps.mjs scripts
//   stage17-paused-steps.json   a 1.3.0 four-league profile on this build, every league's refresh paused:
//                               Stage 13's every-screen steps, then metrics this stage added read in each
//                               league (a new table, new play columns, formulas, the z-score mode)
//   stage17-refresh-steps.json  the same profile with its refresh on: statuses read only until the first
//                               league waits for its turn (its leaderboard and its words on screen read then),
//                               then the app left alone for 55 minutes, as a user would, and the metrics read
//                               again. A status read holds an open worker and restarts its idle timer, so a
//                               watcher that read them all the time would keep every finished worker open.
// The order of turns comes from each file's sync log afterwards (`scripts/sync-steps.mjs`).
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2] ?? 'scripts'
const every = JSON.parse(readFileSync(join(dir, 'stage13-every-screen-steps.json'), 'utf8'))
const load = JSON.parse(readFileSync(join(dir, 'stage13-first-load-whole-steps.json'), 'utf8'))
const LEAGUES = [
  ['nba', 'NBA', 2026],
  ['wnba', 'WNBA', 2026],
  ['ncaam', 'NCAA Men', 2026],
  ['ncaaw', 'NCAA Women', 2026]
]
const METRICS = ['stint_n', 'pbp_go_ahead', 'pbp_sa', 'rts_pct', 'onoff_ts_pct', 'pts']
const probe = {
  eval: `(async () => {
  const out = {}
  for (const [l, , s] of ${JSON.stringify(LEAGUES)}) {
    const r = await window.api.stats.query(l, { entity: 'player', metrics: ${JSON.stringify(METRICS)}, scope: { seasons: [s] }, sort: { metric: 'pts', dir: 'desc' }, limit: 3 })
    const z = await window.api.stats.query(l, { entity: 'player', metrics: ['pts'], scope: { seasons: [s] }, transform: 'zScore', sort: { metric: 'pts', dir: 'desc' }, limit: 2 })
    const first = r.rows[0]
    out[l] = {
      rows: r.rows.length,
      gaps: Object.fromEntries(r.columns.map((c) => [c.id, c.gap ?? c.reason ?? null])),
      values: first ? Object.fromEntries(${JSON.stringify(METRICS)}.map((m) => [m, first.values[m]?.value ?? first.values[m]?.reason ?? null])) : null,
      z: z.rows.map((x) => x.values.pts?.value)
    }
  }
  return JSON.stringify(out)
})()`
}
const errors = {
  eval: '(async () => JSON.stringify({ errors: (await window.api.dev.recentErrors()).map((e) => e.message.slice(0, 200)) }))()'
}
writeFileSync(
  join(dir, 'stage17-paused-steps.json'),
  JSON.stringify([...every, probe, errors], null, 1)
)

const helpers = every.find((x) => x.eval && x.eval.includes('window.pick ='))
const NAMES = Object.fromEntries(LEAGUES.map(([l, n]) => [l, n]))
const waits = {
  eval: `(async () => {
  const L = ${JSON.stringify(LEAGUES.map(([l]) => l))}
  const names = ${JSON.stringify(NAMES)}
  const t0 = performance.now()
  while (performance.now() - t0 < 5 * 60000) {
    const st = await Promise.all(L.map((l) => window.api.stats.status(l)))
    const w = st.findIndex((s) => s.busy && s.waitingFor?.length)
    if (w >= 0) {
      const l = L[w]
      const at = performance.now()
      const r = await window.api.stats.query(l, { entity: 'player', metrics: ['pts', 'reb', 'ast'], scope: { seasons: [(await window.api.stats.seasons(l))[0].season] }, sort: { metric: 'pts', dir: 'desc' }, transform: 'perGame', limit: 10 })
      const ms = Math.round(performance.now() - at)
      try { await pick(names[l]) } catch {}
      await sleep(2500)
      const words = (document.body.innerText.match(/[Ww]aiting for [^\\n]*/g) ?? []).slice(0, 3)
      return JSON.stringify({ atSeconds: Math.round((at - t0) / 1000), league: l, waitingFor: st[w].waitingFor, boardRows: r.rows.length, top: r.rows[0]?.name, ms, words })
    }
    await sleep(3000)
  }
  return 'no league waited in 5 minutes'
})()`
}
const alone = {
  eval: `(async () => { await sleep(55 * 60000); const L = ${JSON.stringify(LEAGUES.map(([l]) => l))}; const st = await Promise.all(L.map((l) => window.api.stats.status(l))); return JSON.stringify(st.map((s, i) => ({ league: L[i], busy: s.busy, waitingFor: s.waitingFor ?? null, builtAt: s.builtAt }))) })()`
}
writeFileSync(
  join(dir, 'stage17-refresh-steps.json'),
  JSON.stringify(
    [
      load[0],
      { wait: 6000 },
      load[2],
      helpers,
      waits,
      { shot: 'refresh-01-waiting' },
      alone,
      { shot: 'refresh-02-after' },
      probe,
      errors
    ],
    null,
    1
  )
)
console.log('stage17-paused-steps.json, stage17-refresh-steps.json')

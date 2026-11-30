#!/usr/bin/env node
// Checks the stints of each player-game (`player_stints`, T1703.3, audit entry 385) on a real load (how a
// check counts: stats-database.md, "Measuring a real load"). Read only, through the built worker. Every
// season the file holds, every season type but the All-Star games, which have no row.
//
// 1. The time of a player-game's stints against the box score's seconds. Which tolerance is the league's:
//    the NBA's box score prints seconds but in 2003-04 and 2004-05, the WNBA's from 2026, whole minutes
//    before, and the colleges' are whole minutes, so 2 seconds and 60 are both shown.
// 2. The stints counted again, apart from the builder:
//    NBA, WNBA: a second source, SportsDataverse's lineup of each play, not the substitutions. The time
//      between one play and the next belongs to the lineup of the later play, and a player's times that
//      touch are one stint. Equal in number; the longest and the time within 2 seconds.
//    Colleges: the feed's "Enters Game" and "Leaves Game" rows read one after another here, so it is the
//      rule and not a second source (the box score in part 1 is). Every row must be exactly equal.
// 3. Through the engine: stints, the average stint and the longest, every player-season, worked here from
//    the table's rows.
// usage: node scripts/check-stints.mjs <folder> --league=nba|wnba|ncaam|ncaaw [--season=2026]
import { leagueArg, openStatsWorker, positional } from './lib/stats-worker.mjs'

const [folder] = positional().filter((a) => !a.startsWith('--season='))
const league = leagueArg()
if (!folder) {
  console.error('usage: node scripts/check-stints.mjs <folder> --league=nba|wnba|ncaam|ncaaw')
  process.exit(1)
}
const only = process.argv.find((a) => a.startsWith('--season='))?.slice('--season='.length)
const { read, query, close } = openStatsWorker(folder, { league })
const college = league.startsWith('ncaa')
const num = (x) => (x === null || x === undefined ? null : Number(x))
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(2)} %` : 'none')
const seasons = (await read('SELECT DISTINCT season AS s FROM player_stints ORDER BY 1'))
  .map((r) => Number(r.s))
  .filter((s) => only === undefined || s === Number(only))
console.log(`${league}: seasons ${seasons[0]} to ${seasons.at(-1)}`)

const PBP = { nba: 'src_nba_pbp', wnba: 'src_wnba_pbp' }[league]
const LINEUPS = { nba: 'src_nba_game_lineups', wnba: 'src_wnba_game_lineups' }[league]

// The periods in regulation and their length: the NBA's quarters of 12 minutes, the WNBA's halves of 20
// before 2006 and quarters of 10 since, the men's halves of 20, the women's quarters of 10. Overtimes are
// of five.
function periods(season) {
  if (league === 'nba') return [4, 720]
  if (league === 'ncaam') return [2, 1200]
  if (league === 'ncaaw') return [4, 600]
  return season < 2006 ? [2, 1200] : [4, 600]
}
const elapsed = (season, p, clock) => {
  const [n, len] = periods(season)
  return `CASE WHEN ${p} <= ${n} THEN (${p} - 1) * ${len} + ${len} - ${clock} ELSE ${n * len} + (${p} - ${n + 1}) * 300 + 300 - ${clock} END`
}
const el = (season, p, clock) => {
  const [n, len] = periods(season)
  return p <= n ? (p - 1) * len + len - clock : n * len + (p - n - 1) * 300 + 300 - clock
}

/** The professional leagues' second count, from the lineup file: runs of a player's times that touch. */
const fromLineups = (season) => {
  const five = (i, side) => `TRY_CAST(l.${side}_player_${i} AS BIGINT)`
  const list = (side) => `[${[1, 2, 3, 4, 5].map((i) => five(i, side)).join(', ')}]`
  const games = `(SELECT nba_game_id FROM game WHERE season = ${season})`
  return `lu AS (SELECT TRY_CAST(l.game_id AS VARCHAR) AS gid, TRY_CAST(l.action_number AS BIGINT) AS an,
                        any_value(list_concat(${list('home')}, ${list('away')})) AS ten
                 FROM ${LINEUPS} l WHERE TRY_CAST(l.game_id AS VARCHAR) IN ${games} GROUP BY 1, 2),
    pb AS (SELECT TRY_CAST(p.game_id AS VARCHAR) AS gid, TRY_CAST(p.order_index AS INTEGER) AS seq,
                  any_value(TRY_CAST(p.action_number AS BIGINT)) AS an
           FROM ${PBP} p WHERE TRY_CAST(p.game_id AS VARCHAR) IN ${games} GROUP BY 1, 2),
    pl AS (SELECT x.game_id, x.period, x.seq, ${elapsed(season, 'x.period', 'x.clock')} AS el,
                  coalesce(last_value(lu.ten IGNORE NULLS) OVER up, first_value(lu.ten IGNORE NULLS) OVER w) AS ten
           FROM play_nba x JOIN game g ON g.game_id = x.game_id
           LEFT JOIN pb ON pb.gid = g.nba_game_id AND pb.seq = x.seq
           LEFT JOIN lu ON lu.gid = g.nba_game_id AND lu.an = pb.an
           WHERE x.season = ${season} AND x.period IS NOT NULL AND x.clock IS NOT NULL
           WINDOW w AS (PARTITION BY x.game_id, x.period ORDER BY x.seq ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING),
                  up AS (PARTITION BY x.game_id, x.period ORDER BY x.seq ROWS UNBOUNDED PRECEDING)),
    seg AS (SELECT game_id, ten, coalesce(prev, start) AS t0, el AS t1 FROM (
              SELECT *, lag(el) OVER (PARTITION BY game_id, period ORDER BY seq) AS prev,
                     ${elapsed(season, 'period', `(CASE WHEN period <= ${periods(season)[0]} THEN ${periods(season)[1]} ELSE 300 END)`)} AS start
              FROM pl)),
    iv AS (SELECT game_id, player_id, t0, t1
           FROM (SELECT game_id, unnest(list_distinct(ten)) AS player_id, t0, t1 FROM seg WHERE t1 > t0)
           WHERE player_id IS NOT NULL),
    f AS (SELECT *, CASE WHEN t0 <= max(t1) OVER (PARTITION BY game_id, player_id ORDER BY t0, t1 ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) THEN 0 ELSE 1 END AS fresh FROM iv),
    k AS (SELECT *, sum(fresh) OVER (PARTITION BY game_id, player_id ORDER BY t0, t1 ROWS UNBOUNDED PRECEDING) AS k FROM f),
    one AS (SELECT game_id, player_id, k, max(t1) - min(t0) AS s FROM k GROUP BY 1, 2, 3),
    second AS (SELECT game_id, player_id, count(*)::INTEGER AS n, sum(s) AS t, max(s) AS longest FROM one GROUP BY 1, 2)`
}

/** A college season's stints, one game at a time, from the feed's rows: the rule, written again. */
async function collegeRows(season) {
  const ends = new Map(
    (
      await read(
        `SELECT game_id, max(period)::INTEGER AS p FROM play_nba WHERE season = ${season} AND period IS NOT NULL GROUP BY 1`
      )
    ).map((r) => [r.game_id, el(season, num(r.p), 0)])
  )
  const rows = await read(
    `SELECT game_id, player_id::VARCHAR AS id, period::INTEGER AS p, clock::DOUBLE AS c, action LIKE '%Enters Game' AS came
     FROM play_nba WHERE season = ${season} AND kind = 'substitution' AND player_id IS NOT NULL AND team_id IS NOT NULL
       AND period IS NOT NULL AND clock IS NOT NULL AND (action LIKE '%Enters Game' OR action LIKE '%Leaves Game')
     ORDER BY game_id, player_id, seq`
  )
  const stays = new Map()
  const push = (key, t0, t1) => {
    if (t1 > t0) stays.set(key, [...(stays.get(key) ?? []), [t0, t1]])
  }
  for (let i = 0; i < rows.length;) {
    const { game_id: g, id } = rows[i]
    const key = `${g}|${id}`
    const mine = []
    for (; i < rows.length && rows[i].game_id === g && rows[i].id === id; i++) mine.push(rows[i])
    if (!stays.has(key)) stays.set(key, [])
    mine.forEach((r, k) => {
      const next = mine[k + 1]
      const t = (x) => el(season, num(x.p), num(x.c))
      if (!r.came && k === 0) push(key, 0, t(r))
      if (r.came && !next) push(key, t(r), ends.get(g))
      if (r.came && next && !next.came) push(key, t(r), t(next))
    })
  }
  const named = new Set(stays.keys())
  for (const b of await read(
    `SELECT game_id, player_id::VARCHAR AS id, seconds::DOUBLE AS s FROM player_game WHERE season = ${season}`
  )) {
    const end = ends.get(b.game_id)
    const key = `${b.game_id}|${b.id}`
    if (end !== undefined && !named.has(key) && num(b.s) >= end - 60) push(key, 0, end)
  }
  const out = new Map()
  for (const [key, xs] of stays) {
    if (!xs.length) continue
    xs.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    const done = []
    for (const [t0, t1] of xs) {
      const top = done.at(-1)
      if (top && t0 <= top[1]) top[1] = Math.max(top[1], t1)
      else done.push([t0, t1])
    }
    const d = done.map(([t0, t1]) => Math.round((t1 - t0) * 10))
    out.set(key, [d.length, d.reduce((a, b) => a + b, 0), Math.max(...d)])
  }
  return out
}

/** The table's rows of a college season against the state machine's: equal in all three, or not. */
async function collegeSeason(season) {
  const want = await collegeRows(season)
  const made = await read(
    `SELECT game_id, player_id::VARCHAR AS id, stint_n, stint_time, stint_longest FROM player_stints WHERE season = ${season}`
  )
  const t = { n: 0, eq: 0, lg: 0, tm: 0, none: 0, only: 0, total: made.length }
  const seen = new Set()
  for (const r of made) {
    const key = `${r.game_id}|${r.id}`
    seen.add(key)
    const w = want.get(key)
    if (!w) t.none++
    else {
      t.n++
      if (w[0] === num(r.stint_n)) t.eq++
      if (w[1] === num(r.stint_time)) t.tm++
      if (w[2] === num(r.stint_longest)) t.lg++
    }
  }
  for (const k of want.keys()) if (!seen.has(k)) t.only++
  return t
}

async function proSeason(season) {
  const [b] = await read(
    `WITH ${fromLineups(season)}
     SELECT count(*)::INTEGER AS n, count(*) FILTER (WHERE s.stint_n = t.n)::INTEGER AS eq,
            count(*) FILTER (WHERE abs(s.stint_longest / 10.0 - t.longest) <= 2)::INTEGER AS lg,
            count(*) FILTER (WHERE abs(s.stint_time / 10.0 - t.t) <= 2)::INTEGER AS tm
     FROM player_stints s JOIN second t USING (game_id, player_id) WHERE s.season = ${season}`
  )
  const [c] = await read(
    `SELECT count(*)::INTEGER AS n FROM player_stints WHERE season = ${season}`
  )
  const [d] = await read(
    `WITH ${fromLineups(season)} SELECT count(*)::INTEGER AS n FROM second t JOIN game g USING (game_id)
     WHERE g.season = ${season} AND g.game_type IS DISTINCT FROM 'all-star'
       AND NOT EXISTS (SELECT 1 FROM player_stints s WHERE s.game_id = t.game_id AND s.player_id = t.player_id)`
  )
  const n = num(b.n)
  return {
    n,
    eq: num(b.eq),
    lg: num(b.lg),
    tm: num(b.tm),
    total: num(c.n),
    none: num(c.n) - n,
    only: num(d.n)
  }
}

console.log('\n1. The time against the box score; 2. the stints counted again')
const tot = { box: 0, w2: 0, w60: 0, n: 0, eq: 0, lg: 0, tm: 0, none: 0, only: 0 }
for (const season of seasons) {
  const [a] = await read(
    `SELECT count(*)::INTEGER AS n, count(*) FILTER (WHERE abs(s.stint_time / 10.0 - b.seconds) <= 2)::INTEGER AS w2,
            count(*) FILTER (WHERE abs(s.stint_time / 10.0 - b.seconds) <= 60)::INTEGER AS w60
     FROM player_stints s JOIN player_game b USING (game_id, player_id) WHERE s.season = ${season}`
  )
  const b = college ? await collegeSeason(season) : await proSeason(season)
  console.log(
    `  ${season}: box 2 s ${pct(num(a.w2), num(a.n))}, 60 s ${pct(num(a.w60), num(a.n))} of ${num(a.n)}; counted again ${b.n} of ${b.total} rows, number equal ${pct(b.eq, b.n)}, longest ${pct(b.lg, b.n)}, time ${pct(b.tm, b.n)}; there alone ${b.only}`
  )
  tot.box += num(a.n)
  tot.w2 += num(a.w2)
  tot.w60 += num(a.w60)
  for (const k of ['n', 'eq', 'lg', 'tm', 'none', 'only']) tot[k] += b[k]
}
const how = college ? 'exactly equal' : 'the longest and the time within 2 seconds'
console.log(
  `  all: box 2 s ${pct(tot.w2, tot.box)}, 60 s ${pct(tot.w60, tot.box)} of ${tot.box.toLocaleString('en')} player-games; counted again (${how}): number ${pct(tot.eq, tot.n)}, longest ${pct(tot.lg, tot.n)}, time ${pct(tot.tm, tot.n)} of ${tot.n.toLocaleString('en')}; rows with none there ${tot.none.toLocaleString('en')}, there and not here ${tot.only.toLocaleString('en')}`
)

// ── 3. Through the engine ────────────────────────────────────────────────────────────────────────

const types = college
  ? (
      await read(
        "SELECT DISTINCT game_type AS t FROM player_game WHERE game_type NOT IN ('all-star', 'preseason')"
      )
    ).map((r) => r.t)
  : ['regular']
const typeSql = `game_type IN (${types.map((t) => `'${t}'`).join(', ')})`
const all = new Map()
let made = 0
const METRICS = ['stint_n', 'stint_avg', 'stint_longest']
for (const season of seasons) {
  const rows = await read(
    `SELECT s.player_id, sum(stint_n)::DOUBLE AS n, sum(stint_time)::DOUBLE AS t, sum(stint_longest)::DOUBLE AS l, count(*)::DOUBLE AS g
     FROM player_stints s JOIN (SELECT DISTINCT player_id, game_type FROM player_game WHERE season = ${season} AND ${typeSql}) b USING (player_id, game_type)
     WHERE s.season = ${season} AND s.${typeSql} GROUP BY 1`
  )
  const by = new Map(rows.map((r) => [String(r.player_id), r]))
  const ids = [...by.keys()].filter((id) => Math.abs(Number(id)) < 2 ** 31)
  made += by.size - ids.length
  for (let i = 0; i < ids.length; i += 60) {
    const chunk = ids.slice(i, i + 60)
    const res = await query({
      entity: 'player',
      metrics: METRICS,
      scope: { seasons: [season], gameTypes: types, players: chunk },
      transform: 'raw',
      limit: 200
    })
    const got = new Map(res.rows.map((r) => [String(r.id), r.values]))
    for (const id of chunk) {
      const r = by.get(id)
      const want = {
        stint_n: num(r.n),
        stint_avg: num(r.t) / 600 / num(r.n),
        stint_longest: num(r.l) / 600 / num(r.g)
      }
      for (const m of METRICS) {
        const t = all.get(m) ?? { source: 0, equal: 0, differ: 0, blank: 0, absent: 0, off: [] }
        all.set(m, t)
        t.source++
        const v = num(got.get(id)?.[m]?.value)
        if (!got.has(id)) t.absent++
        else if (v === null) t.blank++
        else if (Math.abs(v - want[m]) <= 1e-9 * Math.max(1, Math.abs(want[m]))) t.equal++
        else {
          t.differ++
          if (t.off.length < 4) t.off.push(`${season} ${id}: engine ${v}, worked ${want[m]}`)
        }
      }
    }
  }
}
console.log('\n3. Through the engine, player-seasons')
let bad = 0
for (const [m, t] of all) {
  bad += t.differ + t.blank + t.absent
  console.log(
    `  ${m}: worked ${t.source.toLocaleString('en')}, equal ${t.equal.toLocaleString('en')}, differing ${t.differ}, blank ${t.blank}, no row ${t.absent}`
  )
  for (const o of t.off) console.log('     ', o)
}
console.log(`  not asked: ${made} player-seasons whose key is too long to ask for (D28)`)
console.log(`\n${bad ? `${bad} values not equal` : 'every engine value equal'}`)
await close()

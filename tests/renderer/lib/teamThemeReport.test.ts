import { readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CLASH_DISTANCE,
  INTENSITIES,
  accentDistance,
  gameColours,
  normalHex,
  resolvePair,
  teamTheme,
  TEXT_MIN,
  GRAPHIC_MIN,
  HERO_NEAR,
  type ColourPair
} from '@/lib/teamTheme'
import { THEMES } from '@/lib/theme'
import type { LeagueId } from '@shared/leagues'

/**
 * The theme measured on a real load (T1902), run by hand: `TEAM_COLOURS=<out.json of
 * scripts/team-colours.mjs> TEAM_COLOURS_REPORT=<report.md> npx vitest run teamThemeReport`.
 * Skipped otherwise. What it wrote is in `docs/reference/what-was-measured.md`.
 */

interface TeamRow {
  id: number
  season: number
  code: string | null
  name: string | null
  p: string | null
  a: string | null
  d1: boolean | null
}
interface GameRow {
  season: number
  home: number
  away: number
  n: number
}
type Whole = Partial<Record<LeagueId, { teams: TeamRow[]; games: GameRow[] }>>

const source = process.env.TEAM_COLOURS

describe.skipIf(!source)('the theme on a real load', () => {
  it('derives every team of every league and writes the report', () => {
    const whole = JSON.parse(readFileSync(source as string, 'utf8')) as Whole
    const out: string[] = []
    const line = (s = ''): number => out.push(s)
    const r2 = (x: number): string => x.toFixed(2)
    let failures = 0
    for (const [league, data] of Object.entries(whole) as [LeagueId, Whole[LeagueId]][]) {
      if (!data) continue
      const { teams, games } = data
      const key = (t: TeamRow): string => `${t.id}:${t.season}`
      const byKey = new Map(teams.map((t) => [key(t), t]))
      const label = (t: TeamRow): string =>
        `${t.code ?? t.name ?? t.id} ${t.season} (#${t.p ?? '—'}/#${t.a ?? '—'})`
      line(`## ${league}`)
      // Counts by team-season and by team (its latest season).
      const latest = new Map<number, TeamRow>()
      for (const t of teams) if ((latest.get(t.id)?.season ?? -1) < t.season) latest.set(t.id, t)
      const count = (rows: TeamRow[]): string => {
        const none = rows.filter((t) => !normalHex(t.p) && !normalHex(t.a)).length
        const one = rows.filter((t) => !!normalHex(t.p) !== !!normalHex(t.a)).length
        const two = rows.filter((t) => normalHex(t.p) && normalHex(t.a))
        const same = two.filter((t) => t.p === t.a).length
        const near = two.filter(
          (t) =>
            t.p !== t.a &&
            accentDistance(
              { primary: t.p, alternate: null },
              { primary: t.a, alternate: null },
              league
            ) < CLASH_DISTANCE
        ).length
        return `${rows.length} rows: no colour ${none}, one colour ${one}, two identical ${same}, two near-identical (accents < ${CLASH_DISTANCE}) ${near}`
      }
      line(`- Team-seasons: ${count(teams)}`)
      line(`- Teams (latest season): ${count([...latest.values()])}`)
      const d1 = teams.filter((t) => t.d1 === true)
      if (d1.length) line(`- Division I team-seasons: ${count(d1)}`)
      // Every distinct pair, the three themes, three intensities.
      const pairs = new Map<string, TeamRow>()
      for (const t of teams) pairs.set(`${t.p}/${t.a}`, t)
      const stats: Record<string, number> = {}
      const bump = (k: string): number => (stats[k] = (stats[k] ?? 0) + 1)
      let minText = Infinity
      for (const t of pairs.values()) {
        for (const theme of THEMES)
          for (const intensity of INTENSITIES) {
            const m = teamTheme({ primary: t.p, alternate: t.a }, league, theme, intensity).measure
            const tag = `${theme}/${intensity}`
            const fail = (what: string, ratio: number): void => {
              failures++
              line(`  - FAIL ${tag} ${label(t)}: ${what} ${r2(ratio)}`)
            }
            if (m.accent.ratio < GRAPHIC_MIN) fail('accent', m.accent.ratio)
            if (m.ink.ratio < TEXT_MIN) fail('ink', m.ink.ratio)
            if (m.second && m.second.ratio < GRAPHIC_MIN) fail('second', m.second.ratio)
            if (m.fill.ratio < TEXT_MIN) fail('text on fill', m.fill.ratio)
            if (m.hero.ratio < HERO_NEAR) fail('hero vs page', m.hero.ratio)
            if (m.text.fg2 < TEXT_MIN) fail('fg-2 on surfaces', m.text.fg2)
            minText = Math.min(minText, m.text.fg3)
            if (intensity === 'vivid') {
              if (m.accent.k > 0) bump(`${theme}: accent moved`)
              if (m.fill.k > 0 && !m.hero.nearGround) bump(`${theme}: fill moved for its ink`)
              if (m.hero.nearGround) bump(`${theme}: hero near the page, lifted/deepened and edged`)
              bump(`${theme}: ink ${m.fill.on}`)
              if (m.source !== 'team') bump(`source ${m.source}`)
            }
          }
      }
      line(
        `- Distinct colour pairs: ${pairs.size}. In Vivid: ${Object.entries(stats)
          .map(([k, v]) => `${k} ${v}`)
          .join('; ')}`
      )
      line(`- Least fg-3 contrast on any surface, any intensity: ${r2(minText)}`)
      // The clash rule on every pairing of two teams in a game.
      const seen = new Map<string, { d: number; h: TeamRow; a: TeamRow; n: number }>()
      for (const g of games) {
        const h = byKey.get(`${g.home}:${g.season}`)
        const a = byKey.get(`${g.away}:${g.season}`)
        if (!h || !a) continue
        const rh = resolvePair({ primary: h.p, alternate: h.a }, league)
        const ra = resolvePair({ primary: a.p, alternate: a.a }, league)
        const k = `${rh.primary}/${rh.alternate}|${ra.primary}/${ra.alternate}`
        const prev = seen.get(k)
        if (prev) prev.n += g.n
        else seen.set(k, { d: accentDistance(rh, ra, league), h, a, n: g.n })
      }
      const all = [...seen.values()]
      const gamesTotal = all.reduce((s, x) => s + x.n, 0)
      line(`- Colour pairings in games: ${all.length} (${gamesTotal} games)`)
      for (const t of [0.04, 0.06, 0.08, 0.1, 0.12, 0.15, 0.2]) {
        const c = all.filter((x) => x.d < t)
        line(`  - under ${t}: ${c.length} pairings, ${c.reduce((s, x) => s + x.n, 0)} games`)
      }
      const rules: Record<string, number> = {}
      for (const x of all) {
        const g = gameColours(
          { primary: x.h.p, alternate: x.h.a },
          { primary: x.a.p, alternate: x.a.a },
          league
        )
        rules[g.rule] = (rules[g.rule] ?? 0) + 1
        if (g.rule === 'unresolved')
          line(`  - unresolved: ${label(x.h)} v ${label(x.a)} ${r2(x.d)}`)
      }
      line(`- Rule at ${CLASH_DISTANCE}: ${JSON.stringify(rules)}`)
      const sorted = all.sort((a, b) => a.d - b.d)
      const caught = sorted.filter((x) => x.d < CLASH_DISTANCE)
      line(`- Caught (closest first, up to 15):`)
      for (const x of caught.slice(0, 15)) line(`  - ${r2(x.d)} ${label(x.h)} v ${label(x.a)}`)
      if (caught.length > 15) {
        line(`- Caught, nearest the threshold:`)
        for (const x of caught.slice(-6)) line(`  - ${r2(x.d)} ${label(x.h)} v ${label(x.a)}`)
      }
      for (const [lo, hi] of [
        [0.04, 0.06],
        [0.06, 0.08],
        [0.08, 0.1],
        [0.1, 0.12],
        [0.12, 0.14]
      ]) {
        const band = sorted.filter((x) => x.d >= lo && x.d < hi)
        const step = Math.max(1, Math.floor(band.length / 6))
        line(`- Between ${lo} and ${hi} (${band.length}), a sample:`)
        for (let i = 0; i < band.length && i < step * 6; i += step)
          line(`  - ${r2(band[i].d)} ${label(band[i].h)} v ${label(band[i].a)}`)
      }
      line(`- Not caught, nearest the threshold:`)
      for (const x of sorted.filter((y) => y.d >= CLASH_DISTANCE).slice(0, 8))
        line(`  - ${r2(x.d)} ${label(x.h)} v ${label(x.a)}`)
      line()
    }
    line(`Failures: ${failures}`)
    if (process.env.TEAM_COLOURS_REPORT)
      writeFileSync(process.env.TEAM_COLOURS_REPORT, out.join('\n'))
    expect(failures).toBe(0)
  }, 600_000)
})

// Keeps the type import used when the block is skipped.
export type { ColourPair }

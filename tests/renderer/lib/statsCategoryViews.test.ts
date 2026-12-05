import { describe, expect, it } from 'vitest'
import {
  boardCategories,
  categoryViews,
  hasSides,
  KEY_VIEW,
  KEY_STATS,
  parentOf,
  pickerGroups,
  teamSide,
  viewOf
} from '@/lib/stats/categoryViews'
import { columnLimit, tabOf } from '@/lib/stats/leaderboard'
import { LEAGUE_IDS, LEAGUES, type League } from '@shared/leagues'
import { CATALOGUE, metricIn } from '@shared/stats/catalogue'
import { sampleLabel } from '@shared/stats/samples'
import type { MetricDef, MetricInfo } from '@shared/stats/types'

/** The catalogue as a league's renderer receives it: a metric the league lacks reads unavailable. */
function catalogueInfo(league: League): MetricInfo[] {
  return CATALOGUE.map((d) => {
    const def = metricIn(d, league)
    const info: Partial<MetricDef> = { ...def }
    delete info.value
    delete info.sample
    return {
      ...(info as Omit<MetricDef, 'value' | 'sample'>),
      grains: def.published ? ['season'] : ['game', 'season'],
      sampleLabel: sampleLabel(def.sample),
      qualifyLabel: sampleLabel(def.qualifyBy ?? def.sample),
      stability: null
    }
  })
}

const NBA = catalogueInfo(LEAGUES.nba)
const WNBA = catalogueInfo(LEAGUES.wnba)
const players = tabOf('player', 'ALL')
const team = tabOf('team', 'offense')
const opponents = tabOf('team', 'defense')
const ids = (c: { id: string }[]): string[] => c.map((x) => x.id)

describe("a board's category tabs (D52)", () => {
  it('offers only the categories the league has for the kind of row', () => {
    expect(ids(boardCategories(NBA, players))).toEqual([
      'offense',
      'defense',
      'scoring',
      'shooting',
      'playmaking',
      'rebounding',
      'fouls',
      'hustle',
      'play_types',
      'impact',
      // BOBAN's projections (T1703.2) are the NBA's and the WNBA's first player metrics here.
      'predictive',
      'results',
      'playing_time',
      // Fantasy points (T1703.2), as ordinary metrics.
      'fantasy'
    ])
    // No hustle or play types in the WNBA; teams have no playing time.
    const wnba = ids(boardCategories(WNBA, players))
    expect(wnba).not.toContain('hustle')
    expect(wnba).not.toContain('play_types')
    expect(ids(boardCategories(NBA, team))).toContain('predictive')
    expect(ids(boardCategories(NBA, team))).not.toContain('playing_time')
  })

  it("splits a team's specific category by side, and not an umbrella", () => {
    expect(hasSides(team, 'shooting')).toBe(true)
    expect(hasSides(team, 'defense')).toBe(false)
    expect(hasSides(players, 'shooting')).toBe(false)
    const own = categoryViews(NBA, team, 'shooting').flatMap((v) => v.metrics)
    const theirs = categoryViews(NBA, opponents, 'shooting').flatMap((v) => v.metrics)
    // The team's own, and the opponents' acts that are the team's offense (its shots blocked).
    expect([...new Set(own.filter((id) => id.startsWith('opp_')))]).toEqual(['opp_blk'])
    expect(theirs.length).toBeGreaterThan(0)
    expect(theirs.every((id) => id.startsWith('opp_'))).toBe(true)
    // Defense holds the team's steals and the opponents' scoring together, on either tab.
    const defense = categoryViews(NBA, team, 'defense').flatMap((v) => [
      ...v.metrics,
      ...(v.children ?? []).flatMap((c) => c.metrics)
    ])
    expect(defense).toContain('team_stl')
    expect(defense).toContain('opp_pts')
    expect(defense).not.toContain('opp_stl')
  })

  it('opens Offense and Defense on their chosen key stats, as each league has them', () => {
    // Every id of the lists exists in the catalogue, so none is silently skipped.
    const ids = new Set(CATALOGUE.map((m) => m.id))
    for (const end of Object.values(KEY_STATS))
      for (const list of Object.values(end))
        for (const id of list.flat()) expect(ids.has(id), id).toBe(true)
    const first = {
      'team offense': [
        'team_ortg',
        'team_pts',
        'team_efg_pct',
        'team_ts_pct',
        'team_tov_pct',
        'team_orb_pct'
      ],
      'team defense': [
        'team_drtg',
        'opp_pts',
        'opp_efg_pct',
        'opp_ts_pct',
        'opp_tov_pct',
        'team_drb_pct'
      ],
      'player offense': ['pts', 'ts_pct', 'efg_pct', 'fg_pct', 'fg3m', 'fg3_pct'],
      'player defense': ['stl', 'blk', 'stl_pct', 'blk_pct', 'dreb', 'drb_pct']
    }
    for (const id of LEAGUE_IDS) {
      const catalogue = catalogueInfo(LEAGUES[id])
      for (const [label, six] of Object.entries(first)) {
        const [kind, end] = label.split(' ')
        const key = categoryViews(catalogue, kind === 'team' ? team : players, end)[0]
        expect(key.key, `${id} ${label}`).toBe(KEY_VIEW)
        expect(key.metrics.slice(0, 6), `${id} ${label}`).toEqual(six)
        expect(key.metrics.length).toBeLessThanOrEqual(12)
      }
    }
    // The NBA players' defence: rim FG% allowed, deflections and contests, then the models and rating.
    expect(categoryViews(NBA, players, 'defense')[0].metrics.slice(6)).toEqual([
      'def_rim_fg_pct',
      'deflections',
      'contested_shots',
      'sdv_d_rapm',
      'sdv_dbpm',
      'onc_drtg'
    ])
    // Offense's twelfth is the league's offensive model where it has one.
    for (const [id, model] of [
      ['nba', 'sdv_o_rapm'],
      ['wnba', 'sdv_o_rapm'],
      ['ncaam', 'sdv_ncaa_orapm'],
      ['ncaaw', 'sdv_ncaa_orapm']
    ] as const) {
      const key = categoryViews(catalogueInfo(LEAGUES[id]), players, 'offense')[0].metrics
      expect(key[11], id).toBe(model)
      expect(key, id).not.toContain('onc_ortg')
    }
    // A league without tracking takes the next: the colleges' defensive RAPM and box model.
    const ncaam = categoryViews(catalogueInfo(LEAGUES.ncaam), players, 'defense')[0].metrics
    expect(ncaam).not.toContain('def_rim_fg_pct')
    expect(ncaam).toEqual(expect.arrayContaining(['onc_drtg', 'sdv_ncaa_drapm', 'sdv_box_dbpm']))
    expect(categoryViews(catalogueInfo(LEAGUES.ncaam), team, 'offense')[0].metrics).toContain(
      'sdv_adj_o'
    )
  })

  it('opens a player’s Impact on the models, then on-court numbers, BOBAN and composites', () => {
    const impact = (id: (typeof LEAGUE_IDS)[number]): string[] =>
      categoryViews(catalogueInfo(LEAGUES[id]), players, 'impact')[0].metrics
    expect(impact('nba')).toEqual([
      'sdv_rapm',
      'sdv_bpm',
      'bpm',
      'per',
      'ws',
      'ws_48',
      'vorp',
      'onoff_net',
      'onc_net',
      'plus_minus',
      'sdv_boban_skill',
      'gmsc'
    ])
    expect(impact('wnba').slice(0, 6)).toEqual([
      'sdv_rapm',
      'sdv_bpm',
      'per',
      'ws',
      'ws_48',
      'onoff_net'
    ])
    expect(impact('wnba')).toContain('sdv_boban_skill')
    for (const id of ['ncaam', 'ncaaw'] as const) {
      // No box-score plus-minus in the colleges: the one from play by play takes its place.
      expect(impact(id), id).toEqual([
        'sdv_ncaa_rapm',
        'sdv_box_bpm',
        'per',
        'ws',
        'ws_48',
        'onoff_net',
        'onc_net',
        'onc_plus_minus',
        'gmsc',
        'pie'
      ])
    }
    // A team's Impact keeps its three sections, with no Key stats repeating them.
    expect(categoryViews(NBA, team, 'impact').map((v) => v.key)).not.toContain(KEY_VIEW)
  })

  it('opens Fouls, Scoring and a team’s Shooting on their chosen key stats (T1702.4)', () => {
    const college = new Set(['ncaam', 'ncaaw'])
    for (const id of LEAGUE_IDS) {
      const catalogue = catalogueInfo(LEAGUES[id])
      const key = (tab: ReturnType<typeof tabOf>, c: string): string[] =>
        categoryViews(catalogue, tab, c)[0].metrics
      expect(key(players, 'fouls').slice(0, 6), `${id} player fouls`).toEqual(
        college.has(id)
          ? ['pf', 'pbp_pf_shooting', 'pbp_pf_offensive', 'pbp_fd', 'pbp_fd_shooting', 'pbp_and1']
          : ['pf', 'pbp_pf_shooting', 'pbp_pf_offensive', 'nba_pfd', 'pbp_fd', 'pbp_fd_shooting']
      )
      expect(key(team, 'fouls').slice(0, 6), `${id} team fouls`).toEqual([
        'team_pf',
        'team_pbp_pf_shooting',
        'team_pbp_pf_offensive',
        'team_pbp_fd',
        'team_pbp_fd_shooting',
        'team_pbp_and1'
      ])
      expect(key(opponents, 'fouls').slice(0, 6), `${id} opponents' fouls`).toEqual([
        'opp_pf',
        'opp_pbp_pf_shooting',
        'opp_pbp_pf_offensive',
        'opp_pbp_fd',
        'opp_pbp_fd_shooting',
        'opp_pbp_and1'
      ])
      expect(key(players, 'scoring').slice(0, 6), `${id} player scoring`).toEqual(
        college.has(id)
          ? ['pts', 'pts_2pt', 'pts_3pt', 'pts_ft', 'ncaa_trans_pts', 'ncaa_putbacks']
          : ['pts', 'pts_2pt', 'pts_3pt', 'pts_ft', 'nba_pts_paint', 'nba_pts_fb']
      )
      expect(key(team, 'shooting').slice(0, 6), `${id} team shooting`).toEqual([
        'team_fg_pct',
        'team_fg3m',
        'team_fg3_pct',
        'team_ft_pct',
        'team_fta_rate',
        'team_efg_pct'
      ])
      // The offensive-foul turnovers and the team's shots blocked stay in their sub-groups.
      expect(key(players, 'fouls')).not.toContain('pbp_tov_off_foul')
      expect(key(team, 'shooting')).not.toContain('opp_blk')
      expect(
        categoryViews(catalogue, team, 'shooting').find((v) => v.key === 'shooting.field_goals')
          ?.metrics
      ).toContain('opp_blk')
    }
    expect(NBA.find((m) => m.id === 'opp_blk')?.label).toBe('Shots blocked by opponents')
  })

  it('opens a category on one section when a headline would repeat it whole', () => {
    expect(categoryViews(NBA, players, 'results').map((v) => v.key)).toEqual([
      'results.record',
      'results.game_flow'
    ])
    // The colleges' Playing time is short enough for the headline to hold it whole; the NBA's is not.
    const college = categoryViews(catalogueInfo(LEAGUES.ncaam), players, 'playing_time')
    expect(college.some((v) => v.key === KEY_VIEW)).toBe(false)
    expect(categoryViews(NBA, players, 'playing_time')[0].key).toBe(KEY_VIEW)
  })

  it('leads a specific category with its key stats, then each sub-group in order', () => {
    const views = categoryViews(NBA, players, 'rebounding')
    expect(views.map((v) => v.key)).toEqual([
      KEY_VIEW,
      'rebounding.offensive',
      'rebounding.defensive',
      'rebounding.all',
      'rebounding.box_outs'
    ])
    expect(views[0].metrics).toContain('reb')
    expect(views[1].metrics).toContain('oreb')
    expect(views[1].metrics).not.toContain('dreb')
  })

  it("opens an umbrella's heading over 40 metrics on the specific sub-groups of its end", () => {
    const views = categoryViews(NBA, players, 'offense')
    const shooting = views.find((v) => v.key === 'offense.shooting')
    expect(shooting?.children?.map((c) => c.key)).toContain('shooting.corner_threes')
    expect(shooting?.children?.find((c) => c.key === 'shooting.threes')?.label).toBe('Threes')
    const corner = shooting?.children?.find((c) => c.key === 'shooting.corner_threes')
    expect(corner?.metrics).toContain('shot_c3_fg_pct')
    expect(viewOf(views, 'offense.shooting')?.key).toBe(shooting?.children?.[0].key)
    expect(viewOf(views, 'shooting.corner_threes')?.key).toBe('shooting.corner_threes')
    expect(parentOf(views, 'shooting.corner_threes')?.key).toBe('offense.shooting')
    expect(viewOf(views, 'no such view')?.key).toBe(viewOf(views, undefined)?.key)
  })

  it.each(LEAGUE_IDS)('keeps every view within a board’s limit in the %s', (id) => {
    const catalogue = catalogueInfo(LEAGUES[id])
    const tabs = [players, tabOf('player', 'G'), team, opponents]
    let views = 0
    for (const tab of tabs)
      for (const c of boardCategories(catalogue, tab))
        for (const v of categoryViews(catalogue, tab, c.id))
          for (const shown of v.children ?? [v]) {
            views++
            // 39 on a player board without Minutes: its query adds Minutes (`columnLimit`).
            expect(shown.metrics.length, `${tab.id} ${shown.key}`).toBeLessThanOrEqual(
              columnLimit(tab, shown.metrics)
            )
            expect(shown.metrics.length, `${tab.id} ${shown.key}`).toBeGreaterThan(0)
          }
    expect(views).toBeGreaterThan(20)
  })

  it('reaches every metric of a category from its views, without a search', () => {
    for (const tab of [players, team, opponents])
      for (const c of boardCategories(NBA, tab)) {
        const reached = new Set(
          categoryViews(NBA, tab, c.id).flatMap((v) =>
            (v.children ?? [v]).flatMap((x) => x.metrics)
          )
        )
        const listed = pickerGroups(NBA, tab, c.id).flatMap((g) =>
          g.metrics
            // A team's specific category shows the side on screen.
            .filter((m) => !hasSides(tab, c.id) || teamSide(m, c.id) === tab.id)
            .map((m) => m.id)
        )
        for (const m of listed) expect(reached.has(m), `${tab.id} ${c.id} ${m}`).toBe(true)
      }
  })
})

describe("a team metric's side (the review of T1702.3)", () => {
  const side = (id: string, category: string): string =>
    teamSide(
      NBA.find((m) => m.id === id)!,
      category
    )
  const shown = (tab: ReturnType<typeof tabOf>, category: string): string[] =>
    categoryViews(NBA, tab, category).flatMap((v) => v.metrics)
  const sub = (category: string, group: string, tab: ReturnType<typeof tabOf>): string[] =>
    categoryViews(NBA, tab, category).find((v) => v.key === `${category}.${group}`)?.metrics ?? []

  it('follows the end in the categories about the ball: Scoring, Shooting, Playmaking', () => {
    // The team's own shots blocked and turnovers lost to steals read beside its field goals and turnovers.
    expect(side('opp_blk', 'shooting')).toBe('offense')
    expect(side('opp_stl', 'playmaking')).toBe('offense')
    expect(side('opp_tov', 'playmaking')).toBe('defense')
    expect(side('opp_fg_pct', 'shooting')).toBe('defense')
    expect(sub('shooting', 'field_goals', team)).toEqual(
      expect.arrayContaining(['team_fg_pct', 'opp_blk'])
    )
    expect(sub('shooting', 'field_goals', opponents)).toContain('opp_fg_pct')
    expect(shown(opponents, 'shooting')).not.toContain('opp_blk')
    expect(sub('playmaking', 'turnovers', team)).toEqual(
      expect.arrayContaining(['team_tov', 'opp_stl'])
    )
    expect(sub('playmaking', 'turnovers', opponents)).toContain('opp_tov')
    expect(shown(opponents, 'playmaking')).not.toContain('opp_stl')
  })

  it('stays whose box score it is where the acts happen at both ends', () => {
    expect(side('opp_dreb', 'rebounding')).toBe('defense')
    expect(side('team_dreb', 'rebounding')).toBe('offense')
    expect(side('opp_pf', 'fouls')).toBe('defense')
    expect(side('team_stl', 'defense')).toBe('offense')
  })
})

describe('the metric picker by category', () => {
  it('lists a metric under each category it sits in, a category chosen alone', () => {
    const all = pickerGroups(NBA, players)
    const where = all.filter((g) => g.metrics.some((m) => m.id === 'dreb'))
    expect(where.map((g) => `${g.category.id}.${g.group.id}`)).toEqual([
      'defense.rebounding',
      'rebounding.defensive'
    ])
    const one = pickerGroups(NBA, players, 'fouls')
    expect(new Set(one.map((g) => g.category.id))).toEqual(new Set(['fouls']))
    expect(pickerGroups(WNBA, players).some((g) => g.category.id === 'play_types')).toBe(false)
  })
})

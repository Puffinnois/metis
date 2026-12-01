import { beforeAll, describe, expect, it } from 'vitest'
import { gameTable } from '@main/stats/derived/gameTables'
import { OPP_SHOT_COMPONENTS, SHOT_COMPONENTS } from '@main/stats/derived/shots'
import { PLAY_DETAIL_COUNTS, PLAY_DETAIL_TEAM_COMPONENTS } from '@main/stats/derived/playDetail'
import { COMPONENTS, grainsOf } from '@main/stats/engine/registry'
import { modelTable } from '@main/stats/models/build'
import {
  CATALOGUE,
  componentsOf,
  coverageReason,
  covers,
  TEAM_GAMES,
  TOKEN
} from '@shared/stats/catalogue'
import { PLAY_TYPE_SIDES } from '@shared/stats/playTypes'
import { RECORD_COLUMNS, STREAK_COLUMNS } from '@shared/stats/catalogue/records'
import { SAMPLE_LABELS } from '@shared/stats/samples'
import { LEAGUES } from '@shared/leagues'

const seasonLabel = (season: number): string => LEAGUES.nba.seasonLabel(season)
import type { StatsDb } from '@main/stats/db'
import type { MetricDef } from '@shared/stats/types'
import { openTestDb } from '../../fixtures/stats'

/** One side's box score, in round numbers that keep each formula's parts apart. */
interface Side {
  fgm: number
  fga: number
  fg3m: number
  fg3a: number
  ftm: number
  fta: number
  oreb: number
  dreb: number
  reb: number
  ast: number
  stl: number
  blk: number
  tov: number
  pf: number
  pts: number
}

const PLAYER: Side = {
  fgm: 20,
  fga: 40,
  fg3m: 5,
  fg3a: 16,
  ftm: 8,
  fta: 10,
  oreb: 3,
  dreb: 9,
  reb: 12,
  ast: 10,
  stl: 4,
  blk: 2,
  tov: 5,
  pf: 6,
  pts: 53
}
const TEAM: Side = {
  fgm: 80,
  fga: 170,
  fg3m: 25,
  fg3a: 70,
  ftm: 35,
  fta: 45,
  oreb: 20,
  dreb: 70,
  reb: 90,
  ast: 50,
  stl: 15,
  blk: 10,
  tov: 25,
  pf: 40,
  pts: 220
}
const OPP: Side = {
  fgm: 75,
  fga: 180,
  fg3m: 20,
  fg3a: 60,
  ftm: 30,
  fta: 40,
  oreb: 25,
  dreb: 60,
  reb: 85,
  ast: 40,
  stl: 12,
  blk: 8,
  tov: 30,
  pf: 42,
  pts: 200
}

const prefixed = (s: Side, p: string): Record<string, number> =>
  Object.fromEntries(Object.entries(s).map(([k, v]) => [`${p}${k}`, v]))

const tsa = (s: Side): number => s.fga + 0.44 * s.fta
const possOf = (s: Side): number => s.fga + 0.44 * s.fta - s.oreb + s.tov
const pieOf = (s: Side): number =>
  s.pts +
  s.fgm +
  s.ftm -
  s.fga -
  s.fta +
  s.dreb +
  0.5 * s.oreb +
  s.ast +
  s.stl +
  0.5 * s.blk -
  s.pf -
  s.tov

const SECONDS = 3600
const MINUTES = 60
const TEAM_SECONDS = 28800
const TEAM_MINUTES = 480
const POSS_SYM = 0.5 * (possOf(TEAM) + possOf(OPP))
const PIE_TOTAL = pieOf(TEAM) + pieOf(OPP)
const POSS_BREF = 180.5
const ON_POSS = 22.5
// An hour of the team's eight: a side plays five slots, so 0.625 of one slot's minutes.
const X_PIE_DEN = ((5 * SECONDS) / TEAM_SECONDS) * PIE_TOTAL

/**
 * stats.ncaa.org's counts beside the box score, the college leagues' (D40): each side's own, never
 * the box score's. Rim, mid-range and three attempts add up to the field-goal attempts.
 */
interface NcaaSide {
  fgm: number
  fga: number
  fg3m: number
  rimm: number
  rima: number
  midm: number
  mida: number
  pbackm: number
  pbacka: number
  blk_rim: number
  fgm_trans: number
  fga_trans: number
  fg3m_trans: number
  pts_trans: number
  fgm_ast: number
  fg3m_ast: number
  rimm_ast: number
  pts: number
  poss: number
  /** The half-court and the rest of the transition splits (T1703.2), worked out by `halfAndTrans`. */
  [split: string]: number
}

/** A side's half-court counts and the rest of its transition counts, distinct for each side by `k`. */
const halfAndTrans = (k: number): Record<string, number> => ({
  ...{ ast_trans: 2 * k, orb_trans: k, drb_trans: 3 * k, stl_trans: k + 1, blk_trans: k + 2 },
  ...{ midm_trans: k, mida_trans: 3 * k, pts_half: 16 * k, fgm_half: 6 * k, fga_half: 15 * k },
  ...{ fg3m_half: k + 1, fg3a_half: 4 * k, ftm_half: 3 * k, fta_half: 4 * k, rimm_half: 3 * k },
  ...{ rima_half: 5 * k, midm_half: 2 * k, mida_half: 5 * k, ast_half: 4 * k, tov_half: 2 * k },
  ...{ orb_half: k + 3, drb_half: 5 * k, stl_half: k + 4, blk_half: k + 5, off_seconds: 1150 + k }
})
/**
 * A side's counts by situation from stats.ncaa.org's tags and possessions (T1703.2, part 4c), distinct
 * for each side by `k`. The possession counts are a team's alone, harmless on a player's row.
 */
const situationsOf = (k: number): Record<string, number> => ({
  ...{
    tag_games: 10,
    pts_fb: 3 * k + 2,
    pts_offtov: 4 * k + 1,
    pts_paint: 6 * k,
    fgm_paint: 3 * k,
    fga_paint: 5 * k
  },
  ...{ poss_n: 70 + k, poss_first3: 20 + k, poss_first_rim: 15 + k, poss_first_two: 10 + k },
  ...{ poss_first_none: 12 + k, poss_ast: 14 + k }
})
const NCAA_PLAYER: NcaaSide = {
  ...{ fgm: 9, fga: 20, fg3m: 2, rimm: 5, rima: 8, midm: 2, mida: 6, pbackm: 2, pbacka: 3 },
  ...{ blk_rim: 2, fgm_trans: 3, fga_trans: 5, fg3m_trans: 1, pts_trans: 8, fgm_ast: 4 },
  ...{ fg3m_ast: 2, rimm_ast: 3, pts: 24, poss: 60 },
  ...halfAndTrans(1),
  ...situationsOf(1)
}
const NCAA_TEAM: NcaaSide = {
  ...{ fgm: 60, fga: 130, fg3m: 18, rimm: 30, rima: 50, midm: 12, mida: 30, pbackm: 9 },
  ...{ pbacka: 14, blk_rim: 7, fgm_trans: 16, fga_trans: 28, fg3m_trans: 5, pts_trans: 40 },
  ...{ fgm_ast: 38, fg3m_ast: 15, rimm_ast: 17, pts: 160, poss: 140 },
  ...halfAndTrans(7),
  ...situationsOf(7)
}
const NCAA_OPP: NcaaSide = {
  ...{ fgm: 55, fga: 128, fg3m: 15, rimm: 26, rima: 47, midm: 14, mida: 33, pbackm: 7 },
  ...{ pbacka: 12, blk_rim: 5, fgm_trans: 12, fga_trans: 22, fg3m_trans: 3, pts_trans: 30 },
  ...{ fgm_ast: 30, fg3m_ast: 12, rimm_ast: 15, pts: 150, poss: 139 },
  ...halfAndTrans(6),
  ...situationsOf(6)
}
const ncaaColumns = (s: NcaaSide, prefix: string, games: number): Record<string, number> => ({
  ...Object.fromEntries(Object.entries(s).map(([k, v]) => [`${prefix}ncaa_${k}`, v])),
  [`${prefix}ncaa_games`]: games
})

/** The college splits worked by hand: shares of stats.ncaa.org's own counts. */
const NCAA_SHARED: Record<string, (s: NcaaSide) => number> = {
  ncaa_rim_pct: (s) => s.rimm / s.rima,
  ncaa_rim_rate: (s) => s.rima / s.fga,
  ncaa_mid_pct: (s) => s.midm / s.mida,
  ncaa_mid_rate: (s) => s.mida / s.fga,
  ncaa_putbacks: (s) => s.pbackm,
  ncaa_putback_pct: (s) => s.pbackm / s.pbacka,
  ncaa_rim_blocks: (s) => s.blk_rim,
  ncaa_trans_rate: (s) => s.fga_trans / s.fga,
  ncaa_trans_pts: (s) => s.pts_trans,
  ncaa_trans_efg_pct: (s) => (s.fgm_trans + 0.5 * s.fg3m_trans) / s.fga_trans,
  ncaa_assisted_pct: (s) => s.fgm_ast / s.fgm,
  ncaa_assisted_3pm_pct: (s) => s.fg3m_ast / s.fg3m,
  ncaa_assisted_rim_pct: (s) => s.rimm_ast / s.rimm,
  ncaa_trans_ast: (s) => s.ast_trans,
  ncaa_trans_orb: (s) => s.orb_trans,
  ncaa_trans_drb: (s) => s.drb_trans,
  ncaa_trans_stl: (s) => s.stl_trans,
  ncaa_trans_blk: (s) => s.blk_trans,
  ncaa_trans_mid_pct: (s) => s.midm_trans / s.mida_trans,
  ncaa_half_pts: (s) => s.pts_half,
  ncaa_half_efg_pct: (s) => (s.fgm_half + 0.5 * s.fg3m_half) / s.fga_half,
  ncaa_half_rim_pct: (s) => s.rimm_half / s.rima_half,
  ncaa_half_mid_pct: (s) => s.midm_half / s.mida_half,
  ncaa_half_fg3_pct: (s) => s.fg3m_half / s.fg3a_half,
  ncaa_half_ft_pct: (s) => s.ftm_half / s.fta_half,
  ncaa_half_ast: (s) => s.ast_half,
  ncaa_half_tov: (s) => s.tov_half,
  ncaa_half_orb: (s) => s.orb_half,
  ncaa_half_drb: (s) => s.drb_half,
  ncaa_half_stl: (s) => s.stl_half,
  ncaa_half_blk: (s) => s.blk_half,
  ncaa_fb_pts: (s) => s.pts_fb,
  ncaa_offtov_pts: (s) => s.pts_offtov,
  ncaa_paint_pts: (s) => s.pts_paint,
  ncaa_paint_fga: (s) => s.fga_paint,
  ncaa_paint_fg_pct: (s) => s.fgm_paint / s.fga_paint
}
/** A team's own: its possessions and points per 100 of them, both stats.ncaa.org's. */
const NCAA_TEAM_ONLY: Record<string, (s: NcaaSide) => number> = {
  ncaa_sec_per_poss: (s) => s.off_seconds / s.poss,
  ncaa_poss: (s) => s.poss,
  ncaa_rtg: (s) => (100 * s.pts) / s.poss,
  ncaa_poss_first3_pct: (s) => s.poss_first3 / s.poss_n,
  ncaa_poss_first_rim_pct: (s) => s.poss_first_rim / s.poss_n,
  ncaa_poss_first_two_pct: (s) => s.poss_first_two / s.poss_n,
  ncaa_poss_no_shot_pct: (s) => s.poss_first_none / s.poss_n,
  ncaa_poss_ast_pct: (s) => s.poss_ast / s.poss_n
}

/** The stored components of a player's row. */
const PLAYER_ROW: Record<string, number> = {
  ...ncaaColumns(NCAA_PLAYER, '', 2),
  games: 2,
  starts: 1,
  wins: 1,
  losses: 1,
  seconds: SECONDS,
  minutes: MINUTES,
  ...prefixed(PLAYER, ''),
  ...prefixed(TEAM, 'tm_'),
  ...prefixed(OPP, 'opp_'),
  tm_seconds: TEAM_SECONDS,
  plus_minus: 7,
  dd2: 2,
  td3: 1,
  qd4: 0,
  five_by_five: 0,
  pie_total: PIE_TOTAL,
  x_ast_den: 30,
  x_orb_den: 12,
  x_drb_den: 16,
  x_trb_den: 28,
  x_stl_den: 22,
  x_blk_den: 15,
  x_usg_den: 40,
  on_poss: ON_POSS,
  x_pie_den: X_PIE_DEN,
  // The games of the player's own teams, which the engine counts (`TEAM_GAMES`).
  [TEAM_GAMES]: 5
}

/** The stored components of a team's row. */
const TEAM_ROW: Record<string, number> = {
  ...ncaaColumns(NCAA_TEAM, '', 2),
  ...ncaaColumns(NCAA_OPP, 'opp_', 2),
  games: 3,
  box_games: 2,
  starts_known: 2,
  wins: 2,
  losses: 1,
  points_for: 310,
  points_against: 290,
  seconds: TEAM_SECONDS,
  minutes: TEAM_MINUTES,
  ...prefixed(TEAM, ''),
  ...prefixed(OPP, 'opp_'),
  poss: possOf(TEAM),
  opp_poss: possOf(OPP),
  poss_sym: POSS_SYM,
  poss_bref: POSS_BREF,
  paint_pts: 90,
  fast_break_pts: 30,
  turnover_pts: 25,
  opp_paint_pts: 80,
  opp_fast_break_pts: 20,
  opp_turnover_pts: 18,
  starter_pts: 150,
  bench_pts: 70,
  pie_total: PIE_TOTAL
}

/** Each formula the three sides share, written out again by hand from the reference. */
const SHARED: Record<string, (s: Side) => number> = {
  fgm: (s) => s.fgm,
  fga: (s) => s.fga,
  fg_pct: (s) => s.fgm / s.fga,
  fg_miss: (s) => s.fga - s.fgm,
  fg2m: (s) => s.fgm - s.fg3m,
  fg2a: (s) => s.fga - s.fg3a,
  fg2_pct: (s) => (s.fgm - s.fg3m) / (s.fga - s.fg3a),
  fg3m: (s) => s.fg3m,
  fg3a: (s) => s.fg3a,
  fg3_pct: (s) => s.fg3m / s.fg3a,
  ftm: (s) => s.ftm,
  fta: (s) => s.fta,
  ft_pct: (s) => s.ftm / s.fta,
  ft_miss: (s) => s.fta - s.ftm,
  oreb: (s) => s.oreb,
  dreb: (s) => s.dreb,
  reb: (s) => s.reb,
  ast: (s) => s.ast,
  tov: (s) => s.tov,
  stl: (s) => s.stl,
  blk: (s) => s.blk,
  pf: (s) => s.pf,
  efg_pct: (s) => (s.fgm + 0.5 * s.fg3m) / s.fga,
  tsa,
  ts_pct: (s) => s.pts / (2 * tsa(s)),
  pts_per_tsa: (s) => s.pts / tsa(s),
  fg_pts_per_fga: (s) => (2 * s.fgm + s.fg3m) / s.fga,
  pts_per_fga: (s) => s.pts / s.fga,
  fg3a_rate: (s) => s.fg3a / s.fga,
  fg2a_rate: (s) => (s.fga - s.fg3a) / s.fga,
  fta_rate: (s) => s.fta / s.fga,
  ftm_per_fga: (s) => s.ftm / s.fga,
  ast_tov: (s) => s.ast / s.tov,
  ast_ratio: (s) => s.ast / (tsa(s) + s.ast + s.tov),
  tov_pct: (s) => s.tov / (tsa(s) + s.tov),
  pts_2pt: (s) => 2 * (s.fgm - s.fg3m),
  pts_3pt: (s) => 3 * s.fg3m,
  pts_ft: (s) => s.ftm,
  share_pts_2pt: (s) => (2 * (s.fgm - s.fg3m)) / s.pts,
  share_pts_3pt: (s) => (3 * s.fg3m) / s.pts,
  share_pts_ft: (s) => s.ftm / s.pts,
  eff: (s) => s.pts + s.reb + s.ast + s.stl + s.blk - (s.fga - s.fgm) - (s.fta - s.ftm) - s.tov,
  gmsc: (s) =>
    s.pts +
    0.4 * s.fgm -
    0.7 * s.fga -
    0.4 * (s.fta - s.ftm) +
    0.7 * s.oreb +
    0.3 * s.dreb +
    s.stl +
    0.7 * s.ast +
    0.7 * s.blk -
    0.4 * s.pf -
    s.tov
}

const share = (c: keyof Side): number => PLAYER[c] / TEAM[c]

/** What each metric should read on these rows: a worked value for every id in the catalogue. */
/** Player metrics with no team side: the fantasy scoring and combined counts (T1703.2). */
const PLAYER_ONLY: Record<string, (s: Side) => number> = {
  // The NBA's, the WNBA's and DraftKings' scoring, and the combined counts.
  fp_nba: (s) => s.pts + 1.2 * s.reb + 1.5 * s.ast + 3 * s.stl + 3 * s.blk - s.tov,
  fp_wnba: (s) => s.pts + s.fg3m + s.reb + s.ast + 2 * s.stl + 2 * s.blk,
  fp_dk: (s) =>
    s.pts +
    0.5 * s.fg3m +
    1.25 * s.reb +
    1.5 * s.ast +
    2 * s.stl +
    2 * s.blk -
    0.5 * s.tov +
    1.5 * PLAYER_ROW.dd2 +
    3 * PLAYER_ROW.td3,
  pra: (s) => s.pts + s.reb + s.ast,
  pts_reb: (s) => s.pts + s.reb,
  pts_ast: (s) => s.pts + s.ast,
  reb_ast: (s) => s.reb + s.ast,
  stocks: (s) => s.stl + s.blk
}

const EXPECTED: Record<string, number> = {
  ...Object.fromEntries(Object.entries(NCAA_SHARED).map(([id, f]) => [id, f(NCAA_PLAYER)])),
  ...Object.fromEntries(
    Object.entries({ ...NCAA_SHARED, ...NCAA_TEAM_ONLY }).flatMap(([id, f]) => [
      [`team_${id}`, f(NCAA_TEAM)],
      [`opp_${id}`, f(NCAA_OPP)]
    ])
  ),
  ...Object.fromEntries(Object.entries(SHARED).map(([id, f]) => [id, f(PLAYER)])),
  ...Object.fromEntries(Object.entries(PLAYER_ONLY).map(([id, f]) => [id, f(PLAYER)])),
  ...Object.fromEntries(Object.entries(SHARED).map(([id, f]) => [`team_${id}`, f(TEAM)])),
  ...Object.fromEntries(Object.entries(SHARED).map(([id, f]) => [`opp_${id}`, f(OPP)])),

  gp: 2,
  gs: 1,
  min: 60,
  w: 1,
  l: 1,
  win_pct: 0.5,
  pts: 53,
  plus_minus: 7,
  dd2: 2,
  td3: 1,
  qd4: 0,
  five_by_five: 0,
  ast_pct: 10 / 30,
  orb_pct: 3 / 12,
  drb_pct: 9 / 16,
  trb_pct: 12 / 28,
  stl_pct: 4 / 22,
  blk_pct: 2 / 15,
  usg_pct: (tsa(PLAYER) + PLAYER.tov) / 40,
  ast_usg_ratio: 10 / 30 / ((tsa(PLAYER) + PLAYER.tov) / 40),
  min_share: SECONDS / (TEAM_SECONDS / 5),
  gp_share: 2 / 5,
  player_on_poss: ON_POSS,
  pie: pieOf(PLAYER) / X_PIE_DEN,
  share_pts: share('pts'),
  share_fgm: share('fgm'),
  share_fga: share('fga'),
  share_fg3m: share('fg3m'),
  share_fg3a: share('fg3a'),
  share_ftm: share('ftm'),
  share_fta: share('fta'),
  share_oreb: share('oreb'),
  share_dreb: share('dreb'),
  share_reb: share('reb'),
  share_ast: share('ast'),
  share_tov: share('tov'),
  share_stl: share('stl'),
  share_blk: share('blk'),
  share_pf: share('pf'),

  team_gp: 3,
  team_w: 2,
  team_l: 1,
  team_win_pct: 2 / 3,
  team_pts: 310,
  opp_pts: 290,
  team_point_diff: 20,
  team_ast_share: TEAM.ast / TEAM.fgm,
  opp_ast_share: OPP.ast / OPP.fgm,
  team_orb_pct: TEAM.oreb / (TEAM.oreb + OPP.dreb),
  team_drb_pct: TEAM.dreb / (TEAM.dreb + OPP.oreb),
  team_trb_pct: TEAM.reb / (TEAM.reb + OPP.reb),
  team_poss: possOf(TEAM),
  opp_poss: possOf(OPP),
  team_poss_sym: POSS_SYM,
  team_poss_bref: POSS_BREF,
  team_ortg: (100 * TEAM.pts) / POSS_SYM,
  team_drtg: (100 * OPP.pts) / POSS_SYM,
  team_nrtg: (100 * (TEAM.pts - OPP.pts)) / POSS_SYM,
  team_pace: (48 * POSS_SYM) / (TEAM_MINUTES / 5),
  team_pace40: (40 * POSS_SYM) / (TEAM_MINUTES / 5),
  team_ppp: TEAM.pts / POSS_SYM,
  opp_ppp: OPP.pts / POSS_SYM,
  team_paint_pts: 90,
  opp_paint_pts: 80,
  team_fast_break_pts: 30,
  opp_fast_break_pts: 20,
  team_turnover_pts: 25,
  opp_turnover_pts: 18,
  team_share_pts_paint: 90 / TEAM.pts,
  opp_share_pts_paint: 80 / OPP.pts,
  team_share_pts_fb: 30 / TEAM.pts,
  opp_share_pts_fb: 20 / OPP.pts,
  team_share_pts_tov: 25 / TEAM.pts,
  opp_share_pts_tov: 18 / OPP.pts,
  team_starter_pts: 150,
  team_bench_pts: 70,
  team_pie: pieOf(TEAM) / PIE_TOTAL
}

/**
 * The NBA's dashboards (`catalogue/dashboards.ts`): each metric, the published column it reads, and
 * what that column is stored over. A rate is stored times its minutes or possessions, so it reads back
 * as the column over that divisor; a count reads as it is.
 */
/** The standings' records by situation, each wins over its games, and the longest streaks (T1703.2). */
const RECORD_TEST_COLUMNS: string[][] = [
  ...RECORD_COLUMNS.map(([k]) => [`team_rec_${k}`, `rec_${k}_w`, `rec_${k}_g`]),
  ...STREAK_COLUMNS.map(([k]) => [`team_long_${k}_streak`, `streak_${k}`, '-'])
]

const DASHBOARD_COLUMNS = `
  nba_fantasy_pts nba_fantasy_pts -; nba_wnba_fantasy_pts wnba_fantasy_pts -
  nba_ortg off_rating possessions; nba_drtg def_rating possessions; nba_nrtg net_rating possessions
  nba_e_ortg e_off_rating possessions; nba_e_drtg e_def_rating possessions
  nba_e_nrtg e_net_rating possessions; nba_pace pace minutes; nba_e_pace e_pace minutes
  nba_ast_pct ast_pct minutes; nba_ast_to ast_to minutes; nba_ast_ratio ast_ratio minutes
  nba_oreb_pct oreb_pct minutes; nba_dreb_pct dreb_pct minutes; nba_reb_pct reb_pct minutes
  nba_efg_pct efg_pct minutes; nba_ts_pct ts_pct minutes; nba_pie pie minutes
  nba_tov_ratio tm_tov_pct minutes; nba_e_tov_ratio e_tov_pct minutes
  nba_usg_pct usg_pct minutes; nba_e_usg_pct e_usg_pct minutes; nba_poss possessions -
  team_nba_ortg off_rating possessions; team_nba_drtg def_rating possessions
  team_nba_nrtg net_rating possessions; team_nba_e_ortg e_off_rating possessions
  team_nba_e_drtg e_def_rating possessions; team_nba_e_nrtg e_net_rating possessions
  team_nba_pace pace minutes; team_nba_e_pace e_pace minutes; team_nba_ast_pct ast_pct minutes
  team_nba_ast_to ast_to minutes; team_nba_ast_ratio ast_ratio minutes
  team_nba_oreb_pct oreb_pct minutes; team_nba_dreb_pct dreb_pct minutes
  team_nba_reb_pct reb_pct minutes; team_nba_efg_pct efg_pct minutes; team_nba_ts_pct ts_pct minutes
  team_nba_pie pie minutes; team_nba_tov_pct tm_tov_pct minutes; team_nba_poss possessions -
  team_nba_fta_rate fta_rate minutes; opp_nba_efg_pct opp_efg_pct minutes
  opp_nba_fta_rate opp_fta_rate minutes; opp_nba_tov_pct opp_tov_pct minutes
  opp_nba_oreb_pct opp_oreb_pct minutes
  nba_pts_off_tov pts_off_tov -; nba_pts_2_nd_chance pts_2_nd_chance -; nba_pts_fb pts_fb -
  nba_pts_paint pts_paint -; nba_on_opp_pts_off_tov opp_pts_off_tov -
  nba_on_opp_pts_2_nd_chance opp_pts_2_nd_chance -; nba_on_opp_pts_fb opp_pts_fb -
  nba_on_opp_pts_paint opp_pts_paint -; nba_blka blka -; nba_pfd pfd -
  nba_pts_2_nd_chance_share pts_2_nd_chance pts
  team_nba_pts_2_nd_chance_share pts_2_nd_chance pts
  opp_nba_pts_2_nd_chance_share opp_pts_2_nd_chance opp_pts
  team_nba_pts_off_tov pts_off_tov -; team_nba_pts_2_nd_chance pts_2_nd_chance -
  team_nba_pts_fb pts_fb -; team_nba_pts_paint pts_paint -; opp_nba_pts_off_tov opp_pts_off_tov -
  opp_nba_pts_2_nd_chance opp_pts_2_nd_chance -; opp_nba_pts_fb opp_pts_fb -
  opp_nba_pts_paint opp_pts_paint -
  nba_share_fga_2pt pct_fga_2_pt minutes; nba_share_fga_3pt pct_fga_3_pt minutes
  nba_share_pts_2pt pct_pts_2_pt minutes; nba_share_pts_mid pct_pts_2_pt_mr minutes
  nba_share_pts_3pt pct_pts_3_pt minutes; nba_share_pts_ft pct_pts_ft minutes
  nba_share_pts_fb pct_pts_fb minutes; nba_share_pts_off_tov pct_pts_off_tov minutes
  nba_share_pts_paint pct_pts_paint minutes; nba_share_ast_2pm pct_ast_2_pm minutes
  nba_share_uast_2pm pct_uast_2_pm minutes; nba_share_ast_3pm pct_ast_3_pm minutes
  nba_share_uast_3pm pct_uast_3_pm minutes; nba_share_ast_fgm pct_ast_fgm minutes
  nba_share_uast_fgm pct_uast_fgm minutes
  team_nba_share_fga_2pt pct_fga_2_pt minutes; team_nba_share_fga_3pt pct_fga_3_pt minutes
  team_nba_share_pts_2pt pct_pts_2_pt minutes; team_nba_share_pts_mid pct_pts_2_pt_mr minutes
  team_nba_share_pts_3pt pct_pts_3_pt minutes; team_nba_share_pts_ft pct_pts_ft minutes
  team_nba_share_pts_fb pct_pts_fb minutes; team_nba_share_pts_off_tov pct_pts_off_tov minutes
  team_nba_share_pts_paint pct_pts_paint minutes; team_nba_share_ast_2pm pct_ast_2_pm minutes
  team_nba_share_uast_2pm pct_uast_2_pm minutes; team_nba_share_ast_3pm pct_ast_3_pm minutes
  team_nba_share_uast_3pm pct_uast_3_pm minutes; team_nba_share_ast_fgm pct_ast_fgm minutes
  team_nba_share_uast_fgm pct_uast_fgm minutes
  nba_share_fgm pct_fgm minutes; nba_share_fga pct_fga minutes; nba_share_fg3m pct_fg3_m minutes
  nba_share_fg3a pct_fg3_a minutes; nba_share_ftm pct_ftm minutes; nba_share_fta pct_fta minutes
  nba_share_oreb pct_oreb minutes; nba_share_dreb pct_dreb minutes; nba_share_reb pct_reb minutes
  nba_share_ast pct_ast minutes; nba_share_tov pct_tov minutes; nba_share_stl pct_stl minutes
  nba_share_blk pct_blk minutes; nba_share_blka pct_blka minutes; nba_share_pf pct_pf minutes
  nba_share_pfd pct_pfd minutes; nba_share_pts pct_pts minutes
  nba_def_ws def_ws -`
  .split(/[;\n]/)
  .map((line) => line.trim().split(/\s+/))
  .filter((parts) => parts.length === 3)

/**
 * Player tracking (`catalogue/tracking.ts`): each metric, the column it reads and what it divides by,
 * a tracked count or the minutes. Written out by hand so a formula over the wrong part fails.
 */
const TRACKING_COLUMNS = `
  dist_miles dist_miles -; dist_miles_off dist_miles_off -; dist_miles_def dist_miles_def -
  avg_speed avg_speed minutes; avg_speed_off avg_speed_off minutes
  avg_speed_def avg_speed_def minutes
  touches touches -; front_ct_touches front_ct_touches -; time_of_poss time_of_poss -
  sec_per_touch avg_sec_per_touch touches; drib_per_touch avg_drib_per_touch touches
  pts_per_touch points touches
  drives drives -; drive_fgm drive_fgm -; drive_fga drive_fga -; drive_fg_pct drive_fgm drive_fga
  drive_ftm drive_ftm -; drive_fta drive_fta -; drive_ft_pct drive_ftm drive_fta
  drive_pts drive_pts -; drive_pts_per_drive drive_pts drives
  drive_passes drive_passes -; drive_passes_pct drive_passes drives; drive_ast drive_ast -
  drive_ast_pct drive_ast drives; drive_tov drive_tov -; drive_tov_pct drive_tov drives
  drive_pf drive_pf -; drive_pf_pct drive_pf drives
  passes_made passes_made -; passes_received passes_received -; potential_ast potential_ast -
  secondary_ast secondary_ast -; ft_ast ft_ast -; ast_pts_created ast_pts_created -
  ast_adj ast_adj -; ast_per_pass ast passes_made; ast_adj_per_pass ast_adj passes_made
  potential_ast_conv ast potential_ast
  catch_shoot_fgm catch_shoot_fgm -; catch_shoot_fga catch_shoot_fga -
  catch_shoot_fg_pct catch_shoot_fgm catch_shoot_fga; catch_shoot_fg3m catch_shoot_fg3_m -
  catch_shoot_fg3a catch_shoot_fg3_a -; catch_shoot_fg3_pct catch_shoot_fg3_m catch_shoot_fg3_a
  catch_shoot_pts catch_shoot_pts -
  pull_up_fgm pull_up_fgm -; pull_up_fga pull_up_fga -; pull_up_fg_pct pull_up_fgm pull_up_fga
  pull_up_fg3m pull_up_fg3_m -; pull_up_fg3a pull_up_fg3_a -
  pull_up_fg3_pct pull_up_fg3_m pull_up_fg3_a; pull_up_pts pull_up_pts -
  eff_catch_shoot_pts catch_shoot_pts -; eff_pull_up_pts pull_up_pts -
  eff_catch_shoot_fg_pct catch_shoot_fg_pct minutes; eff_pull_up_fg_pct pull_up_fg_pct minutes
  eff_efg_pct eff_fg_pct minutes
  def_rim_fgm def_rim_fgm -; def_rim_fga def_rim_fga -; def_rim_fg_pct def_rim_fgm def_rim_fga
  ${['reb', 'oreb', 'dreb']
    .map(
      (r) =>
        `${r}_contest ${r}_contest -; ${r}_uncontest ${r}_uncontest -; ${r}_chances ${r}_chances -;` +
        `${r}_chance_defer ${r}_chance_defer -; ${r}_contest_pct ${r}_contest ${r};` +
        `${r}_chance_pct ${r} ${r}_chances; avg_${r}_dist avg_${r}_dist ${r}`
    )
    .join('\n')}
  ${['elbow', 'post', 'paint']
    .map((a) => {
      const t = `${a}_touch`
      return (
        `${a}_touches ${a}_touches -; ${t}_fg_pct ${t}_fgm ${t}_fga; ${t}_ft_pct ${t}_ftm ${t}_fta;` +
        `${t}_pts_per_touch ${t}_pts ${a}_touches; ${t}_pass_pct ${t}_passes ${a}_touches;` +
        `${t}_ast_pct ${t}_ast ${a === 'elbow' ? `${t}_passes` : `${a}_touches`};` +
        `${t}_tov_pct ${t}_tov ${a}_touches; ${t}_foul_pct ${t}_fouls ${a}_touches;` +
        ['fgm', 'fga', 'ftm', 'fta', 'pts', 'passes', 'ast', 'tov', 'fouls']
          .map((c) => `${t}_${c} ${t}_${c} -`)
          .join(';')
      )
    })
    .join('\n')}`
  .split(/[;\n]/)
  .map((line) => line.trim().split(/\s+/))
  .filter((parts) => parts.length === 3)

/** Hustle (`catalogue/hustle.ts`): players' and teams' counts read the same columns. */
const HUSTLE_COLUMNS = `
  ${[
    ['contested_shots', 'contested_shots'],
    ['contested_shots_2pt', 'contested_shots_2_pt'],
    ['contested_shots_3pt', 'contested_shots_3_pt'],
    ['deflections', 'deflections'],
    ['charges_drawn', 'charges_drawn'],
    ['screen_assists', 'screen_assists'],
    ['screen_ast_pts', 'screen_ast_pts'],
    ['loose_balls', 'loose_balls_recovered'],
    ['off_loose_balls', 'off_loose_balls_recovered'],
    ['def_loose_balls', 'def_loose_balls_recovered'],
    ['box_outs', 'box_outs'],
    ['off_box_outs', 'off_boxouts'],
    ['def_box_outs', 'def_boxouts']
  ]
    .map(([id, c]) => `${id} ${c} -; team_${id} ${c} -`)
    .join(';')}
  off_loose_balls_pct off_loose_balls_recovered loose_balls_recovered
  team_off_loose_balls_pct off_loose_balls_recovered loose_balls_recovered
  off_box_outs_pct off_boxouts box_outs; team_off_box_outs_pct off_boxouts box_outs
  box_out_team_rebs box_out_player_team_rebs -; box_out_rebs box_out_player_rebs -
  box_out_team_reb_pct pct_box_outs_team_reb box_outs; box_out_reb_pct pct_box_outs_reb box_outs`
  .split(/[;\n]/)
  .map((line) => line.trim().split(/\s+/))
  .filter((parts) => parts.length === 3)

/**
 * Play types (`catalogue/playTypes.ts`): for each type and side, every measure and the columns it
 * divides. Written out per measure, so a formula over the wrong part fails.
 */
const PLAY_TYPE_COLUMNS = PLAY_TYPE_SIDES.flatMap(({ key: k }) =>
  [
    ['poss', `${k}_poss`, '-'],
    ['freq', `${k}_freq_poss`, `${k}_all_poss`],
    ['pts', `${k}_pts`, '-'],
    ['ppp', `${k}_pts`, `${k}_poss`],
    ['fgm', `${k}_fgm`, '-'],
    ['fga', `${k}_fga`, '-'],
    ['fg_pct', `${k}_fgm`, `${k}_fga`],
    ['efg_pct', `${k}_efg_w`, `${k}_fga`],
    ['ft_freq', `${k}_ft_w`, `${k}_poss`],
    ['tov_freq', `${k}_tov_w`, `${k}_poss`],
    ['sf_freq', `${k}_sf_w`, `${k}_poss`],
    ['and1_freq', `${k}_and1_w`, `${k}_poss`],
    ['score_freq', `${k}_score_w`, `${k}_poss`]
  ].map(([m, c, by]) => [`pt_${k}_${m}`, c, by])
)

/**
 * Matchups (`catalogue/matchups.ts`): a defender's counts, their rates, and the shares by position. The
 * points per 100 are worked out below.
 */
const MATCHUP_COLUMNS = `
  matchup_min matchup_minutes -; matchup_poss possessions -; matchup_pts player_pts -
  matchup_team_pts team_pts -; matchup_fgm matchup_fgm -; matchup_fga matchup_fga -
  matchup_fg_pct matchup_fgm matchup_fga; matchup_fg3m matchup_fg3_m -; matchup_fg3a matchup_fg3_a -
  matchup_fg3_pct matchup_fg3_m matchup_fg3_a; matchup_ftm matchup_ftm -; matchup_fta matchup_fta -
  matchup_ast matchup_ast -; matchup_tov matchup_tov -; matchup_blk matchup_blk -; matchup_sfl sfl -
  ${['g', 'f', 'c']
    .map(
      (p) =>
        `matchup_${p}_time_pct pos_${p}_minutes pos_all_minutes;` +
        `matchup_${p}_fg_pct pos_${p}_fgm pos_${p}_fga`
    )
    .join(';')}`
  .split(/[;\n]/)
  .map((line) => line.trim().split(/\s+/))
  .filter((parts) => parts.length === 3)

/** The matchup points per 100 partial possessions, and the columns they divide. */
const MATCHUP_PER_100 = [
  ['matchup_pts_per_100', 'player_pts', 'possessions'],
  ...['g', 'f', 'c'].map((p) => [`matchup_${p}_pts_per_100`, `pos_${p}_pts`, `pos_${p}_poss`])
]

/**
 * SportsDataverse's impact models (`catalogue/impact.ts`): each stored times what it was fitted on, so
 * it reads back over that; WAR is added up; DARKO and BOBAN are stored times games; the box prior and
 * REML RAPM times the regular season's possessions.
 */
const IMPACT_COLUMNS = `
  sdv_rapm rapm impact_poss; sdv_o_rapm o_rapm off_poss; sdv_d_rapm d_rapm def_poss
  sdv_adj_rapm adj_rapm impact_poss; sdv_o_adj_rapm o_adj_rapm off_poss
  sdv_d_adj_rapm d_adj_rapm def_poss; sdv_spm spm minutes; sdv_ospm ospm minutes
  sdv_dspm dspm minutes; sdv_bpm bpm minutes; sdv_obpm obpm minutes; sdv_dbpm dbpm minutes
  sdv_war war -; sdv_darko_skill darko_filtered_skill state_rows
  sdv_darko_next darko_projected_rating state_rows; sdv_darko_sd darko_projected_sd state_rows
  sdv_boban_skill boban_filtered_skill state_rows; sdv_boban_next boban_projected_rating state_rows
  sdv_boban_sd boban_projected_sd state_rows; sdv_box_prior box_prior prior_poss
  sdv_o_box_prior o_box_prior prior_off_poss; sdv_d_box_prior d_box_prior prior_def_poss
  sdv_reml_rapm reml_rapm prior_poss; sdv_o_reml_rapm o_reml_rapm prior_off_poss
  sdv_d_reml_rapm d_reml_rapm prior_def_poss
  sdv_current_impact ci_total ci_rows; sdv_o_current_impact ci_off ci_rows
  sdv_d_current_impact ci_def ci_rows; sdv_expected_impact ce_total ce_rows
  sdv_o_expected_impact ce_off ce_rows; sdv_d_expected_impact ce_def ce_rows
  sdv_current_prior ci_prior ci_rows; sdv_o_current_prior ci_o_prior ci_rows
  sdv_d_current_prior ci_d_prior ci_rows
  raptor_total rp_total rp_poss; raptor_offense rp_off rp_poss; raptor_defense rp_def rp_poss
  raptor_box_total rp_box_total rp_mposs; raptor_box_offense rp_box_off rp_mposs
  raptor_box_defense rp_box_def rp_mposs; raptor_onoff_total rp_onoff_total rp_mposs
  raptor_onoff_offense rp_onoff_off rp_mposs; raptor_onoff_defense rp_onoff_def rp_mposs
  raptor_war rp_war -; raptor_predator rp_pred_total rp_poss
  raptor_predator_offense rp_pred_off rp_poss; raptor_predator_defense rp_pred_def rp_poss
  raptor_pace_impact rp_pace rp_pace_poss
  darko_dpm dk_dpm dk_rows; darko_o_dpm dk_o_dpm dk_rows; darko_d_dpm dk_d_dpm dk_rows
  darko_box_dpm dk_box_dpm dk_rows; darko_on_off_dpm dk_on_off_dpm dk_rows
  darko_x_minutes dk_x_minutes dk_rows; darko_x_pace dk_x_pace dk_rows
  darko_x_pts_100 dk_x_pts_100 dk_rows; darko_x_ast_100 dk_x_ast_100 dk_rows
  darko_x_fg_pct dk_x_fg_pct dk_rows; darko_x_fg3_pct dk_x_fg3_pct dk_rows
  darko_x_ft_pct dk_x_ft_pct dk_rows
  ${['fg50', 'fg200', 'fg3_50', 'fg3_200']
    .flatMap((w) =>
      ['cur', 'prev', 'start', 'career', 'dprev', 'dseason', 'dcareer'].map(
        (v) => `rw_${w}_${v} rw_${w}_${v} rw_${w}_q`
      )
    )
    .join(';')}`
  .split(/[;\n]/)
  .map((line) => line.trim().split(/\s+/))
  .filter((parts) => parts.length === 3)

/**
 * SportsDataverse's college models (`catalogue/collegeDepth.ts`): each stored times what it was fitted
 * on, so it reads back over that.
 */
const COLLEGE_MODEL_COLUMNS = `
  sdv_adj_o sdv_adj_o_w games; sdv_adj_d sdv_adj_d_w games; sdv_adj_em sdv_adj_em_w games
  sdv_adj_tempo sdv_adj_tempo_w games; sdv_raw_o sdv_raw_o_w games; sdv_raw_d sdv_raw_d_w games
  sdv_adj_em_blend sdv_adj_em_blend_w games; sdv_box_bpm sdv_box_bpm_w minutes
  sdv_box_obpm sdv_box_obpm_w minutes; sdv_box_dbpm sdv_box_dbpm_w minutes
  sdv_ncaa_rapm ncaa_rapm_w possessions; sdv_ncaa_orapm ncaa_orapm_w ncaa_rapm_off_poss
  sdv_ncaa_drapm ncaa_drapm_w ncaa_rapm_def_poss; sdv_ncaa_team_rapm ncaa_trapm_w ncaa_trapm_poss
  sdv_ncaa_team_orapm ncaa_trapm_off_w ncaa_trapm_poss
  sdv_ncaa_team_drapm ncaa_trapm_def_w ncaa_trapm_poss`
  .split(/[;\n]/)
  .map((line) => line.trim().split(/\s+/))
  .filter((parts) => parts.length === 3)

/** Games out (`catalogue/availability.ts`): counts of games, summed as published. */
const AVAILABILITY_COLUMNS = [
  ['games_out_injury', 'games_out_injury', '-'],
  ['games_out_other', 'games_out_other', '-']
]

/** One published row: a different value in every column, so a metric reading the wrong one fails. */
const PUBLISHED_ROW: Record<string, number> = {
  games: 50,
  minutes: 2000,
  possessions: 4000,
  ...Object.fromEntries(
    [
      ...new Set(
        [
          ...DASHBOARD_COLUMNS,
          ...RECORD_TEST_COLUMNS,
          ...RECORD_TEST_COLUMNS,
          ...TRACKING_COLUMNS,
          ...HUSTLE_COLUMNS,
          ...PLAY_TYPE_COLUMNS,
          ...MATCHUP_COLUMNS,
          ...MATCHUP_PER_100,
          ...IMPACT_COLUMNS,
          ...COLLEGE_MODEL_COLUMNS,
          ...AVAILABILITY_COLUMNS
        ]
          .flatMap(([, c, by]) => [c, by])
          .filter((c) => !['-', 'games', 'minutes', 'possessions'].includes(c))
      )
    ].map((c, i) => [c, 1000 + 37 * i])
  )
}

/** The worked-out ones: eFG% counts a three as one and a half makes, chances leave out deferred ones. */
const efgOf = (p: string): number =>
  (PUBLISHED_ROW[`${p}_fgm`] + 0.5 * PUBLISHED_ROW[`${p}_fg3_m`]) / PUBLISHED_ROW[`${p}_fga`]
const adjChanceOf = (r: string): number =>
  PUBLISHED_ROW[r] / (PUBLISHED_ROW[`${r}_chances`] - PUBLISHED_ROW[`${r}_chance_defer`])

Object.assign(EXPECTED, {
  ...Object.fromEntries(
    [
      ...DASHBOARD_COLUMNS,
      ...RECORD_TEST_COLUMNS,
      ...TRACKING_COLUMNS,
      ...HUSTLE_COLUMNS,
      ...PLAY_TYPE_COLUMNS,
      ...MATCHUP_COLUMNS,
      ...IMPACT_COLUMNS,
      ...COLLEGE_MODEL_COLUMNS,
      ...AVAILABILITY_COLUMNS
    ].map(([id, c, by]) => [
      id,
      by === '-' ? PUBLISHED_ROW[c] : PUBLISHED_ROW[c] / PUBLISHED_ROW[by]
    ])
  ),
  ...Object.fromEntries(
    MATCHUP_PER_100.map(([id, c, by]) => [id, (100 * PUBLISHED_ROW[c]) / PUBLISHED_ROW[by]])
  ),
  nba_pace40: (40 * PUBLISHED_ROW.pace) / PUBLISHED_ROW.minutes / 48,
  // The families no college source publishes (D44): listed, never read; their formula counts games.
  team_net_rank: TEAM_ROW.games,
  team_quadrant1: TEAM_ROW.games,
  team_poll_rank: TEAM_ROW.games,
  team_tournament_seed: TEAM_ROW.games,
  team_nba_pace40: (40 * PUBLISHED_ROW.pace) / PUBLISHED_ROW.minutes / 48,
  catch_shoot_efg_pct: efgOf('catch_shoot'),
  pull_up_efg_pct: efgOf('pull_up'),
  reb_chance_pct_adj: adjChanceOf('reb'),
  oreb_chance_pct_adj: adjChanceOf('oreb'),
  dreb_chance_pct_adj: adjChanceOf('dreb')
})

/**
 * One player's line in `player_on_court` (`catalogue/onCourt.ts`): the team on and off the floor and
 * the player's own counts, in round numbers that keep each formula's parts apart.
 */
const ON_COURT_ROW: Record<string, number> = {
  games: 60,
  minutes: 1500,
  on_secs: 90000,
  on_poss: 3000,
  on_opp_poss: 2990,
  on_pts: 3450,
  on_opp_pts: 3300,
  on_fgm: 1250,
  on_fga: 2600,
  on_fg3m: 400,
  on_fg3a: 1100,
  on_fta: 700,
  on_tov: 420,
  on_oreb: 300,
  on_dreb: 900,
  on_opp_oreb: 280,
  on_opp_dreb: 950,
  on_opp_fgm: 1200,
  on_opp_fga: 2550,
  on_opp_fg3m: 380,
  on_opp_fg3a: 1050,
  on_opp_fta: 650,
  on_opp_tov: 400,
  off_poss: 1000,
  off_opp_poss: 1010,
  off_pts: 1100,
  off_opp_pts: 1120,
  off_fgm: 400,
  off_fga: 900,
  off_fg3m: 120,
  off_fg3a: 340,
  off_fta: 230,
  off_tov: 150,
  off_oreb: 95,
  off_dreb: 310,
  off_opp_fgm: 410,
  off_opp_fga: 910,
  off_opp_fg3m: 130,
  off_opp_fg3a: 350,
  off_opp_fta: 220,
  off_opp_tov: 140,
  off_opp_oreb: 105,
  off_opp_dreb: 290,
  p_fgm: 300,
  p_fga: 600,
  p_fta: 200,
  p_tov: 90,
  p_ast: 250,
  p_oreb: 40,
  p_dreb: 180,
  p_stl: 45,
  p_blk: 30
}

const ON_DRTG = (100 * 3300) / 2990
const OFF_DRTG = (100 * 1120) / 1010

/** The rates on and off and on less off, worked from the row by hand: [on, off]. */
const ON_OFF_RATES: Record<string, [on: number, off: number]> = {
  efg_pct: [1450 / 2600, 460 / 900],
  opp_efg_pct: [1390 / 2550, 475 / 910],
  ts_pct: [3450 / (2 * (2600 + 308)), 1100 / (2 * (900 + 101.2))],
  opp_ts_pct: [3300 / (2 * (2550 + 286)), 1120 / (2 * (910 + 96.8))],
  fg3a_rate: [1100 / 2600, 340 / 900],
  opp_fg3a_rate: [1050 / 2550, 350 / 910],
  fta_rate: [700 / 2600, 230 / 900],
  opp_fta_rate: [650 / 2550, 220 / 910],
  tm_tov_pct: [420 / 3000, 150 / 1000],
  opp_tov_pct: [400 / 2990, 140 / 1010],
  tm_orb_pct: [300 / 1250, 95 / 385],
  tm_drb_pct: [900 / 1180, 310 / 415],
  tm_trb_pct: [1200 / 2430, 405 / 800]
}

for (const [id, [on, off]] of Object.entries(ON_OFF_RATES)) {
  Object.assign(EXPECTED, {
    [`onc_${id}`]: on,
    [`offc_${id}`]: off,
    [`onoff_${id}`]: on - off
  })
}

Object.assign(EXPECTED, {
  stint_n: 180,
  stint_avg: 1500 / 180,
  stint_longest: 700 / 60,
  onc_min: 1500,
  onc_poss: 3000,
  onc_pts: ON_COURT_ROW.on_pts,
  onc_opp_pts: ON_COURT_ROW.on_opp_pts,
  onc_plus_minus: 150,
  onc_ortg: 115,
  onc_drtg: ON_DRTG,
  onc_net: 115 - ON_DRTG,
  offc_ortg: 110,
  offc_drtg: OFF_DRTG,
  offc_net: 110 - OFF_DRTG,
  onoff_ortg: 5,
  onoff_drtg: ON_DRTG - OFF_DRTG,
  onoff_net: 115 - ON_DRTG - (110 - OFF_DRTG),
  onc_pace: (2880 * (3000 + 2990)) / 2 / 90000,
  onc_usg_pct: (600 + 0.44 * 200 + 90) / (2600 + 0.44 * 700 + 420),
  onc_ast_pct: 250 / (1250 - 300),
  onc_orb_pct: 40 / (300 + 950),
  onc_drb_pct: 180 / (900 + 280),
  onc_trb_pct: (40 + 180) / (300 + 900 + 280 + 950),
  onc_stl_pct: 45 / 2990,
  onc_blk_pct: 30 / (2550 - 1050)
})

/**
 * Shot zones (`catalogue/shots.ts`): every count of the shot tables, both sides, a different number
 * each, so a formula over the wrong count fails. The expected makes and points are stored in
 * thousandths.
 */
/**
 * One row of a model table's values with the box-score divisors beside them (Plan Stage 10): the
 * ratings read a team's state, so every column differs, and SRS = MOV + SOS. The box-score
 * composites (Plan T1005) store parts that add up: a PER of 20 over 2,000 minutes is 40,000.
 */
const MODEL_ROW: Record<string, number> = {
  games: 10,
  srs_games: 10,
  wins: 6,
  elo: 1587.5,
  elo_pre: 1580,
  win_prob: 0.6,
  elo_exp_wins: 5.25,
  // The season forecast (Plan T1003): odds as shares of the runs.
  runs: 10000,
  proj_w: 50.4,
  proj_l: 31.6,
  p_playoffs: 0.9,
  p_top6: 0.7,
  p_play_in: 0.2,
  p_round2: 0.55,
  p_conf_finals: 0.3,
  p_finals: 0.15,
  p_title: 0.08,
  mean_seed: 4.25,
  mov: 3.25,
  sos: -1.5,
  srs: 1.75,
  games_left: 40,
  sos_left: 0.5,
  minutes: 2000,
  box_games: 10,
  cmp_minutes: 2000,
  sc_poss: 900,
  tot_poss: 1600,
  pprod: 1800,
  stops: 500,
  d_poss: 1000,
  drtg_num: 108000,
  per_num: 40000,
  ows: 7,
  dws: 3,
  ws: 10,
  bpm_num: 8000,
  obpm_num: 5000,
  vorp: 3.5,
  position_num: 6000,
  role_num: 5000,
  adj_poss: 950,
  adj_ortg: 114.5,
  adj_drtg: 109.25,
  adj_nrtg: 5.25,
  adj_league: 112,
  adj_home: 2.75
}

/** Team strength from the scores (Plan T1001): 310 points for, 290 against, 2-1. */
const PYTH = 1 / (1 + (290 / 310) ** 14)

Object.assign(EXPECTED, {
  team_srs: 1.75,
  team_sos: -1.5,
  team_sos_left: 0.5,
  team_games_left: 40,
  team_adj_ortg: 114.5,
  team_adj_drtg: 109.25,
  team_adj_nrtg: 5.25,
  team_adj_home: 2.75,
  team_mov: 20 / 3,
  team_pyth_pct: PYTH,
  team_pyth_w: 3 * PYTH,
  team_pyth_l: 3 * (1 - PYTH),
  team_win_resid: 2 - 3 * PYTH,
  per: 20,
  ows: 7,
  dws: 3,
  ws: 10,
  ws_48: 0.24,
  bpm: 4,
  obpm: 2.5,
  dbpm: 1.5,
  vorp: 3.5,
  pprod: 1800,
  poss_used: 1600,
  scoring_poss: 900,
  floor_pct: 0.5625,
  ortg_ind: 112.5,
  drtg_ind: 108,
  stops: 500,
  stop_pct: 0.5,
  bpm_position: 3,
  bpm_role: 2.5,
  team_ws: 10,
  team_ows: 7,
  team_dws: 3,
  team_vorp: 3.5,
  team_pprod: 1800,
  team_elo: 1587.5,
  team_elo_exp_w: 5.25,
  team_elo_w_over: 0.75,
  team_proj_w: 50.4,
  team_proj_l: 31.6,
  team_playoff_pct: 0.9,
  team_top6_pct: 0.7,
  team_play_in_pct: 0.2,
  team_round2_pct: 0.55,
  team_conf_finals_pct: 0.3,
  team_finals_pct: 0.15,
  team_title_pct: 0.08,
  team_mean_seed: 4.25,
  team_forecast_runs: 10000
})

const SHOT_ROW: Record<string, number> = Object.fromEntries(
  [...SHOT_COMPONENTS, ...OPP_SHOT_COMPONENTS].map((c, i) => [
    c,
    /x(fgm|pts)$/.test(c) ? 50_000 + 1_013 * i : 100 + 7 * i
  ])
)

/** Each measure of a zone, band or type, written out from reference section 7. */
const SHOT_MEASURES: Record<
  string,
  (r: (m: string) => number, all: (m: string) => number) => number
> = {
  fga: (r) => r('fga'),
  fgm: (r) => r('fgm'),
  fg_pct: (r) => r('fgm') / r('fga'),
  freq: (r, all) => r('fga') / all('shots_fga'),
  pps: (r) => r('pts') / r('fga'),
  efg_pct: (r) => r('pts') / (2 * r('fga')),
  fg_rel: (r) => (r('fgm') - r('xfgm') / 1000) / r('fga'),
  pps_rel: (r) => (r('pts') - r('xpts') / 1000) / r('fga'),
  ast_pct: (r) => r('ast') / r('fgm')
}

function shotExpected(id: string): number {
  const [, side, rest] = /^(team_shot_|opp_shot_|shot_)(.+)$/.exec(id) ?? []
  const p = side === 'opp_shot_' ? 'opp_' : ''
  const all = (c: string): number => SHOT_ROW[`${p}${c}`]
  if (rest === 'avg_dist') return all('dist_sum') / all('dist_n')
  if (rest === 'pts_above') return all('shots_pts') - all('shots_xpts') / 1000
  if (rest === 'pps_above') return (all('shots_pts') - all('shots_xpts') / 1000) / all('shots_fga')
  const measure = Object.keys(SHOT_MEASURES)
    .sort((a, b) => b.length - a.length)
    .find((m) => rest.endsWith(`_${m}`))
  if (!measure) throw new Error(`${id}: no measure`)
  const key = rest.slice(0, -(measure.length + 1))
  return SHOT_MEASURES[measure]((m) => SHOT_ROW[`${p}${key}_${m}`], all)
}

Object.assign(
  EXPECTED,
  Object.fromEntries(
    CATALOGUE.filter((m) => m.family === 'shots').map((m) => [m.id, shotExpected(m.id)])
  )
)

/**
 * Play-derived stats (`catalogue/plays.ts`): every count of the play tables, both sides, a different
 * number each, with the box score's makes and attempts the rates read beside them.
 */
const PLAY_ROW: Record<string, number> = {
  // A player's stints (`catalogue/stints.ts`): 180 in 60 games, 900,000 tenths of a second on the floor.
  stint_n: 180,
  stint_time: 900000,
  stint_longest: 420000,
  stint_games: 60,
  ...Object.fromEntries(
    [...new Set([...PLAY_DETAIL_COUNTS, ...PLAY_DETAIL_TEAM_COMPONENTS])].map((c, i) => [
      c,
      /_ds$/.test(c) ? 20_000 + 97 * i : 10 + 3 * i
    ])
  ),
  fga: 1500,
  fgm: 700,
  opp_fga: 1600,
  opp_fgm: 750,
  pts: 1850,
  opp_pts: 1900
}

/** Each play-derived metric, written out from its description. */
function playExpected(id: string): number {
  const [, side, rest] = /^(team_pbp_|opp_pbp_|pbp_)(.+)$/.exec(id) ?? []
  const p = side === 'opp_pbp_' ? 'opp_' : ''
  const r = (c: string): number => PLAY_ROW[`${p}${c}`]
  const shared = (c: string): number => PLAY_ROW[c]
  const g = shared('flow_games')
  switch (rest) {
    case 'tov_live_share':
      return r('tov_live') / r('tov')
    case 'tov_bad_pass_share':
    case 'tov_lost_ball_share':
    case 'tov_off_foul_share':
    case 'tov_travel_share':
      return r(rest.replace('_share', '')) / r('tov')
    case 'pf_shooting_share':
      return r('pf_shooting') / r('pf')
    case 'flagrant':
      return r('pf_flagrant1') + r('pf_flagrant2')
    case 'and1_pct':
      return r('and1_ftm') / r('and1')
    case 'and1_rate':
      return r('and1') / r('fgm')
    case 'trip_rate':
      return (r('ft_trip2') + r('ft_trip3') + r('and1')) / r('fga')
    case 'ft_trips':
      return r('ft_trip2') + r('ft_trip3') + r('ft_front')
    case 'sa':
      return r('fga') + r('ft_trip2') + r('ft_trip3') + r('ft_front')
    case 'psa':
      return (
        (100 * (r('pts') - r('ft_techm'))) /
        (r('fga') + r('ft_trip2') + r('ft_trip3') + r('ft_front'))
      )
    case 'blk_rec_pct':
      return r('blk_rec') / r('blk_n')
    case 'jump_pct':
      return r('jump_won') / r('jump_n')
    case 'challenge_pct':
      return r('challenges_won') / r('challenges')
    case 'bonus_got':
      return shared('opp_bonus_given')
    case 'ast2_share':
      return r('made2_ast') / (r('made2_ast') + r('made2_unast'))
    case 'ast3_share':
      return r('made3_ast') / (r('made3_ast') + r('made3_unast'))
    case 'unast_share':
      return (
        (r('made2_unast') + r('made3_unast')) /
        (r('made2_ast') + r('made2_unast') + r('made3_ast') + r('made3_unast'))
      )
    case 'ast_pts':
      return p === '' && side === 'pbp_'
        ? 2 * r('ast2') + 3 * r('ast3')
        : 2 * r('made2_ast') + 3 * r('made3_ast')
    case 'ast_to3_share':
      return r('ast3') / (r('ast2') + r('ast3'))
    case 'lead_changes':
    case 'times_tied':
      return shared(rest) / g
    case 'tied_share':
      return shared('tied_ds') / shared('game_ds')
    case 'largest_lead':
    case 'best_run':
      return r(rest) / g
    case 'lead_share':
      return r('lead_ds') / shared('game_ds')
    case 'drought':
      return r('drought_ds') / 600 / g
    case 'drought_fg':
      return r('drought_fg_ds') / 600 / g
    default:
      // A count: the column of the same name.
      if (!(`${p}${rest}` in PLAY_ROW)) throw new Error(`${id}: no worked value`)
      return r(rest)
  }
}

Object.assign(
  EXPECTED,
  Object.fromEntries(
    CATALOGUE.filter((m) => m.family === 'plays' && m.built !== 'player_stints').map((m) => [
      m.id,
      playExpected(m.id)
    ])
  )
)

// A league index reads its rate's formula; the engine divides it by the league's (engine tests).
Object.assign(
  EXPECTED,
  Object.fromEntries(
    CATALOGUE.filter((m) => m.index !== undefined && m.relative !== 'added').map((m) => [
      m.id,
      EXPECTED[m.index!]
    ])
  )
)

// What an added count's own row counts, before the league's rate is taken off (engine tests).
Object.assign(EXPECTED, {
  ts_add: PLAYER.pts,
  team_ts_add: TEAM.pts,
  opp_ts_add: OPP.pts,
  fg_add: EXPECTED.pts_2pt + EXPECTED.pts_3pt,
  team_fg_add: EXPECTED.team_pts_2pt + EXPECTED.team_pts_3pt,
  opp_fg_add: EXPECTED.opp_pts_2pt + EXPECTED.opp_pts_3pt
})

const fill = (m: MetricDef, row: Record<string, number>): string =>
  m.value.replace(TOKEN, (_, c: string) => {
    if (!(c in row)) throw new Error(`${m.id}: no ${c} in the worked row`)
    return `${row[c]}`
  })

describe('the metrics with no percentile by design', () => {
  it('are the shares of games and minutes and the late-game counts, players, teams and opponents', () => {
    const counts = ['go_ahead', 'game_winner', 'buzzer', 'buzzer_winner'].flatMap((k) =>
      ['pbp_', 'team_pbp_', 'opp_pbp_'].map((p) => p + k)
    )
    expect(
      CATALOGUE.filter((m) => m.unranked)
        .map((m) => m.id)
        .sort()
    ).toEqual(['gp_share', 'min_share', ...counts].sort())
  })
})

describe('the metric catalogue', () => {
  it('has unique ids, for players and teams', () => {
    const ids = CATALOGUE.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(CATALOGUE.filter((m) => m.entity === 'player').length).toBeGreaterThan(70)
    expect(CATALOGUE.filter((m) => m.entity === 'team').length).toBeGreaterThan(90)
  })

  it('computes every metric from components the tables hold, at the grains it has', () => {
    for (const m of CATALOGUE) {
      // A model table holds its values, the box scores the rest; a sum per season has the season only.
      if (m.model) {
        const table = modelTable(m.model)
        const whole = table?.kind === 'sum' && table.grain === 'season'
        expect(grainsOf(m), m.id).toEqual(whole ? ['season'] : ['game', 'season'])
        for (const c of componentsOf(m)) {
          expect(
            table?.components.includes(c) || COMPONENTS[m.entity].has(c),
            `${m.id}: ${c}`
          ).toBe(true)
        }
        continue
      }
      // A built table holds the counts, the box scores the rest, at both grains.
      if (m.built) {
        const built = gameTable(m.built)
        expect(grainsOf(m), m.id).toEqual(['game', 'season'])
        for (const c of componentsOf(m)) {
          expect(
            built?.components.includes(c) || COMPONENTS[m.entity].has(c),
            `${m.id}: ${c}`
          ).toBe(true)
        }
        continue
      }
      // A published metric has only the season, and `grainsOf` checks its table holds the components;
      // one a game table holds too answers at the game grain from it.
      if (m.published) {
        const games = gameTable(m.publishedGames)
        expect(grainsOf(m), m.id).toEqual(games ? ['game', 'season'] : ['season'])
        for (const c of games ? componentsOf(m) : []) {
          expect(games?.components, `${m.id}: ${c}`).toContain(c)
        }
        continue
      }
      expect(grainsOf(m), m.id).toEqual(['game', 'season'])
      for (const c of componentsOf(m)) {
        // The player's own teams' games are the engine's, no column of the tables.
        if (c !== TEAM_GAMES) expect(COMPONENTS[m.entity], `${m.id}: ${c}`).toContain(c)
      }
    }
  })

  it('states the fields of reference section 19.4 on every metric', () => {
    for (const m of CATALOGUE) {
      expect(m.description, m.id).toMatch(/^[A-Z].+[.)]$/)
      expect(m.label.length, m.id).toBeGreaterThan(1)
      expect(m.short.length, m.id).toBeLessThanOrEqual(14)
      expect(['recorded', 'derived', 'estimated', 'model'], m.id).toContain(m.kind)
      expect(['sum', 'ratio'], m.id).toContain(m.aggregation)
      expect(m.sources.length, m.id).toBeGreaterThan(0)
      expect(m.firstSeason, m.id).toBeGreaterThanOrEqual(1994)
      if (m.entity === 'team') expect(m.side, m.id).toBeDefined()
      if (m.entity === 'team') expect(m.minSample, m.id).toBeUndefined()
    }
  })

  it('gives every player rate a minimum to qualify', () => {
    const none = CATALOGUE.filter(
      (m) =>
        m.entity === 'player' && m.aggregation === 'ratio' && m.sample !== 'games' && !m.minSample
    ).map((m) => m.id)
    expect(none).toEqual([])
  })

  it('names what every sample counts', () => {
    const unnamed = CATALOGUE.filter((m) => !SAMPLE_LABELS[m.sample]).map(
      (m) => `${m.id}: ${m.sample}`
    )
    expect(unnamed).toEqual([])
  })

  it("flips an opponent's direction, and reads their side of the game", () => {
    const m = (id: string): MetricDef => CATALOGUE.find((x) => x.id === id)!
    expect(m('team_efg_pct')).toMatchObject({ direction: 'higher', side: 'offense' })
    expect(m('opp_efg_pct')).toMatchObject({
      direction: 'lower',
      side: 'defense',
      label: 'Opponent effective field-goal percentage',
      sample: 'opp_fga'
    })
    expect(m('team_tov')).toMatchObject({ direction: 'lower' })
    expect(m('opp_tov')).toMatchObject({ direction: 'higher', sample: 'box_games' })
    expect(m('opp_fga').value).toBe('{opp_fga}')
  })

  it('divides a team’s counts by its box scores, and its points by its games', () => {
    const m = (id: string): MetricDef => CATALOGUE.find((x) => x.id === id)!
    expect(m('team_ast').perGameBy).toBe('box_games')
    expect(m('team_pts').perGameBy).toBeUndefined()
    for (const id of ['team_ts_add', 'opp_fg_add']) {
      expect(m(id), id).toMatchObject({ perGameBy: 'box_games', sample: 'box_games' })
    }
    expect(m('ts_add').perGameBy).toBeUndefined()
    expect(m('team_bench_pts').perGameBy).toBe('starts_known')
  })

  it('says on every RAPTOR column head and label that it is FiveThirtyEight’s (D54)', () => {
    const raptor = CATALOGUE.filter((m) => m.published === 'pub_player_raptor')
    // The total and its ends, the box and on/off parts and their ends, WAR, PREDATOR and its ends,
    // and the pace impact.
    expect(raptor).toHaveLength(14)
    for (const m of raptor) {
      expect(m.id, m.id).toMatch(/^raptor_/)
      // Its own family, so no screen tags it with SportsDataverse's name.
      expect(m.family, m.id).toBe('raptor')
      expect(m.short, m.id).toMatch(/ 538$/)
      expect(m.label, m.id).toMatch(/\(FiveThirtyEight\)$/)
      expect(m.description, m.id).toContain('FiveThirtyEight’s published value')
      expect(m.sources, m.id).toEqual(['FiveThirtyEight’s RAPTOR (CC BY 4.0)'])
      // Through 2021-22, then the reason; the box and on/off parts from 2013-14, when tracking began.
      expect(m.missingSeasons?.[0], m.id).toBe(2023)
      expect(m.missingReason, m.id).toMatch(/^Published through 2021-22/)
      expect(m.firstSeason, m.id).toBe(/_(box|onoff)_/.test(m.id) ? 2014 : 1994)
      expect(m.leagues?.wnba?.unavailable, m.id).toMatch(/covers the NBA alone/)
      expect(m.leagues?.ncaam?.unavailable, m.id).toMatch(/RAPTOR covers the NBA alone/)
    }
  })

  it('says on every impact model’s column head and label that it is SportsDataverse’s', () => {
    const impact = CATALOGUE.filter((m) => m.family === 'impact')
    // The NBA's and WNBA's sixteen, BOBAN's three and the NBA's box prior and REML RAPM (T1703.2),
    // and the college leagues' BPM and two RAPM fits (T1302.6).
    // And the current impact's nine (T1703.2).
    expect(impact).toHaveLength(43)
    for (const m of impact) {
      expect(m.short, m.id).toMatch(/ SDV$/)
      expect(m.label, m.id).toMatch(/\(SportsDataverse\)$/)
      expect(m.description, m.id).toMatch(/SportsDataverse’s own (calculation|model|fit)/)
      // The college models name the SportsDataverse release they come from (D44).
      expect(m.sources[0], m.id).toMatch(/^SportsDataverse's /)
      if (!m.leagues?.ncaam || m.leagues.nba !== null) {
        expect(m.sources, m.id).toEqual(["SportsDataverse's impact models"])
      }
    }
    // DARKO and BOBAN are one regular season's state, so they answer for one season at a time.
    const one = impact.filter((m) => m.oneSeason)
    expect(one.map((m) => [m.id, m.published])).toEqual([
      ['sdv_boban_skill', 'pub_player_boban'],
      ['sdv_boban_next', 'pub_player_boban'],
      ['sdv_boban_sd', 'pub_player_boban'],
      ...['', 'o_', 'd_'].map((p) => [`sdv_${p}current_impact`, 'pub_player_current_impact']),
      ...['', 'o_', 'd_'].map((p) => [`sdv_${p}expected_impact`, 'pub_player_expected_impact']),
      ...['', 'o_', 'd_'].map((p) => [`sdv_${p}current_prior`, 'pub_player_current_impact']),
      ['sdv_darko_skill', 'pub_player_darko'],
      ['sdv_darko_next', 'pub_player_darko'],
      ['sdv_darko_sd', 'pub_player_darko']
    ])
    // The dataset dropped DARKO's columns in November 2026: the three answer with that reason, and
    // point to BOBAN as another model, never as DARKO under a new name.
    for (const m of one.filter((x) => x.id.includes('darko'))) {
      expect(m.unavailable, m.id).toMatch(
        /^The dataset dropped its DARKO columns in November 2026./
      )
      expect(m.unavailable, m.id).toContain('not DARKO')
    }
    for (const m of one.filter((x) => x.id.includes('boban'))) {
      expect(m.unavailable, m.id).toBeUndefined()
      expect(m.label, m.id).not.toMatch(/DARKO/)
    }
  })

  it('reads a play type on defense from the defender’s side', () => {
    const m = (id: string): MetricDef => CATALOGUE.find((x) => x.id === id)!
    expect(m('pt_iso_ppp')).toMatchObject({ direction: 'higher', published: 'pub_player_pt_iso' })
    expect(m('pt_d_iso_ppp')).toMatchObject({
      direction: 'lower',
      label: 'Isolation defense points per possession',
      published: 'pub_player_pt_d_iso',
      sample: 'd_iso_poss'
    })
    expect(m('pt_iso_tov_freq').direction).toBe('lower')
    expect(m('pt_d_iso_tov_freq').direction).toBe('higher')
    expect(m('pt_d_iso_freq').direction).toBe('neutral')
    // Seven types are published on defense, eleven on offense, each with thirteen measures.
    const ppp = CATALOGUE.filter((x) => x.family === 'play_types' && x.id.endsWith('_ppp'))
    expect(ppp.filter((x) => x.id.startsWith('pt_d_'))).toHaveLength(7)
    expect(CATALOGUE.filter((x) => x.family === 'play_types')).toHaveLength(18 * 13)
  })
})

describe('every formula, against a value worked by hand', () => {
  let db: StatsDb
  let values: Record<string, number | null>

  beforeAll(async () => {
    db = await openTestDb()
    const columns = CATALOGUE.map(
      (m) =>
        `(${fill(
          m,
          m.published
            ? PUBLISHED_ROW
            : m.model
              ? MODEL_ROW
              : m.family === 'plays'
                ? PLAY_ROW
                : m.family === 'on_court'
                  ? ON_COURT_ROW
                  : m.built?.startsWith('ncaa_situation_')
                    ? m.entity === 'player'
                      ? PLAYER_ROW
                      : TEAM_ROW
                    : m.built
                      ? SHOT_ROW
                      : m.entity === 'player'
                        ? PLAYER_ROW
                        : TEAM_ROW
        )})::DOUBLE AS "${m.id}"`
    )
    values = (await db.get<Record<string, number | null>>(`SELECT ${columns.join(', ')}`)) ?? {}
  })

  it('has a worked value for every metric, and none for a metric that is gone', () => {
    const ids = CATALOGUE.map((m) => m.id)
    expect(ids.filter((id) => !(id in EXPECTED))).toEqual([])
    expect(Object.keys(EXPECTED).filter((id) => !ids.includes(id))).toEqual([])
  })

  it.each(CATALOGUE.map((m) => [m.id] as const))('%s', (id) => {
    expect(values[id]).toBeCloseTo(EXPECTED[id], 6)
  })

  it('reads a ratio with nothing under it as null, not Infinity', async () => {
    const zeros = (m: MetricDef): string => m.value.replace(TOKEN, () => '0')
    // A rating read as a state is a value, not a division: it stays a ratio so no transform divides it.
    const ratios = CATALOGUE.filter(
      (m) => m.aggregation === 'ratio' && modelTable(m.model)?.kind !== 'state'
    )
    const row = await db.get<Record<string, number | null>>(
      `SELECT ${ratios.map((m) => `(${zeros(m)})::DOUBLE AS "${m.id}"`).join(', ')}`
    )
    expect(ratios.filter((m) => row?.[m.id] !== null).map((m) => m.id)).toEqual([])
  })
})

describe('coverage', () => {
  const plusMinus = { firstSeason: 1997 }
  const paint = { firstSeason: 2009, missingSeasons: [2018] }

  it('knows the seasons a metric has', () => {
    expect(covers(plusMinus, 1996)).toBe(false)
    expect(covers(plusMinus, 1997)).toBe(true)
    expect(covers(paint, 2017)).toBe(true)
    expect(covers(paint, 2018)).toBe(false)
  })

  it('gives a reason only when no season in scope has it', () => {
    expect(coverageReason(plusMinus, [1996], LEAGUES.nba)).toBe('Recorded from 1996-97.')
    expect(coverageReason(plusMinus, [1996, 1997], LEAGUES.nba)).toBeNull()
    expect(coverageReason(paint, [2018], LEAGUES.nba)).toBe('Not in the source for 2017-18.')
    expect(coverageReason(paint, [2008], LEAGUES.nba)).toBe('Recorded from 2008-09.')
  })

  it('writes a season as the screens do', () => {
    expect(seasonLabel(2026)).toBe('2025-26')
    expect(seasonLabel(2000)).toBe('1999-00')
    expect(seasonLabel(1994)).toBe('1993-94')
  })
})

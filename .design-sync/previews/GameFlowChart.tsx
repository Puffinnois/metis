import { GameFlowChart } from 'metis-ui'

// The chart reads a game's scoring plays through the app's bridge (`api.stats.gameFlow`). The
// stand-in bridge holds no data, so this file answers that one call, by the game's id; a game it
// does not know is left unanswered and the chart stays in its wait.

// A fixed sequence, so every capture draws the same games.
const sequence = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

interface Play {
  t: number
  period: number
  clock: number
  home: boolean
  pts: number
  fg: boolean
  homeScore: number
  awayScore: number
}

const QUARTER = 720
const OVERTIME = 300
const startOf = (period: number): number =>
  period <= 4 ? (period - 1) * QUARTER : 4 * QUARTER + (period - 5) * OVERTIME
const lengthOf = (periods: number): number => startOf(periods + 1)

// The scoring plays from `from` to `to` seconds: `lean` is the home side's share of them by period.
function plays(
  next: () => number,
  from: number,
  to: number,
  score: { home: number; away: number },
  lean: (period: number) => number
): Play[] {
  const out: Play[] = []
  let t = from + 8 + 20 * next()
  while (t < to - 4) {
    const period = t < 4 * QUARTER ? Math.floor(t / QUARTER) + 1 : 5
    const home = next() < lean(period)
    const kind = next()
    const pts = kind < 0.14 ? 1 : kind < 0.7 ? 2 : 3
    if (home) score.home += pts
    else score.away += pts
    const at = Math.round(t)
    out.push({
      t: at,
      period,
      clock: startOf(period + 1) - at,
      home,
      pts,
      fg: pts > 1,
      homeScore: score.home,
      awayScore: score.away
    })
    t += 12 + 38 * next()
  }
  return out
}

// The counts under the chart, by the rules the app states there: a run ends at any point by the
// other side, a tie is a score that levels the game, times are game clock.
function summary(points: Play[], length: number) {
  const side = () => ({ largestLead: 0, timeLeading: 0, bestRun: 0, drought: 0, droughtFg: 0 })
  const sides = { home: side(), away: side() }
  const last = { home: 0, away: 0, homeFg: 0, awayFg: 0 }
  let leadChanges = 0
  let timesTied = 0
  let leader = 0
  let timeTied = points.length ? points[0].t : length
  let run = { home: null as boolean | null, pts: 0 }
  points.forEach((p, i) => {
    const margin = p.homeScore - p.awayScore
    const sign = Math.sign(margin)
    if (sign === 0) timesTied += 1
    else {
      if (leader !== 0 && sign !== leader) leadChanges += 1
      leader = sign
    }
    sides.home.largestLead = Math.max(sides.home.largestLead, margin)
    sides.away.largestLead = Math.max(sides.away.largestLead, -margin)
    const span = (i + 1 < points.length ? points[i + 1].t : length) - p.t
    if (sign > 0) sides.home.timeLeading += span
    else if (sign < 0) sides.away.timeLeading += span
    else timeTied += span
    run = run.home === p.home ? { home: p.home, pts: run.pts + p.pts } : { home: p.home, pts: p.pts }
    const key = p.home ? 'home' : 'away'
    sides[key].bestRun = Math.max(sides[key].bestRun, run.pts)
    sides[key].drought = Math.max(sides[key].drought, p.t - last[key])
    last[key] = p.t
    if (p.fg) {
      sides[key].droughtFg = Math.max(sides[key].droughtFg, p.t - last[`${key}Fg`])
      last[`${key}Fg`] = p.t
    }
  })
  for (const key of ['home', 'away'] as const) {
    sides[key].drought = Math.max(sides[key].drought, length - last[key])
    sides[key].droughtFg = Math.max(sides[key].droughtFg, length - last[`${key}Fg`])
  }
  return { leadChanges, timesTied, timeTied, length, home: sides.home, away: sides.away }
}

const flow = (points: Play[], periods: number, homeTeam: string, awayTeam: string) => ({
  points,
  periods,
  season: 2026,
  homeTeam,
  awayTeam,
  summary: summary(points, lengthOf(periods)),
  reason: null
})

// A game the road side led early and the home side took in the second half: the first sequence
// that gives one, so the story shows lead changes and both sides' shading.
function regulation() {
  const lean = (period: number): number => [0.4, 0.48, 0.6, 0.56][period - 1]
  for (let seed = 1; seed < 400; seed++) {
    const score = { home: 0, away: 0 }
    const game = flow(plays(sequence(seed), 0, 4 * QUARTER, score, lean), 4, 'BOS', 'NYK')
    const { leadChanges, home, away } = game.summary
    if (score.home > score.away && leadChanges >= 3 && away.largestLead >= 10 && home.largestLead >= 8)
      return game
  }
  throw new Error('no sequence gives the comeback')
}

// A close one: level at the end of regulation, decided in overtime.
function overtime() {
  for (let seed = 1; seed < 4000; seed++) {
    const next = sequence(seed)
    const score = { home: 0, away: 0 }
    const first = plays(next, 0, 4 * QUARTER - 12, score, () => 0.5)
    const gap = score.home - score.away
    if (gap === 0 || Math.abs(gap) > 3) continue
    // The side behind levels it with seconds left: a free throw for one, a field goal for more.
    if (gap > 0) score.away += gap
    else score.home -= gap
    const level: Play = {
      t: 4 * QUARTER - 5,
      period: 4,
      clock: 5,
      home: gap < 0,
      pts: Math.abs(gap),
      fg: Math.abs(gap) > 1,
      homeScore: score.home,
      awayScore: score.away
    }
    const extra = plays(next, 4 * QUARTER, 4 * QUARTER + OVERTIME, score, () => 0.5)
    if (score.home === score.away || extra.length < 6) continue
    const game = flow([...first, level, ...extra], 5, 'DEN', 'MIN')
    const { leadChanges, home, away } = game.summary
    if (leadChanges >= 9 && home.largestLead <= 13 && away.largestLead <= 13) return game
  }
  throw new Error('no sequence gives the overtime')
}

const BOS_NYK = '0022500731'
const DEN_MIN = '0022500894'
const NO_PLAYS = '0029400412'
const WAITING = '0022501187'

const ANSWERS: Record<string, unknown> = {
  [BOS_NYK]: regulation(),
  [DEN_MIN]: overtime(),
  [NO_PLAYS]: {
    points: [],
    periods: 4,
    season: 1995,
    homeTeam: 'CHI',
    awayTeam: 'ORL',
    summary: null,
    reason: 'The play by play starts in 1996-97.'
  }
}

const never = new Promise<never>(() => {})
const bridge = (window as any).api
bridge.stats.gameFlow = (_league: string, game: string) =>
  ANSWERS[game] ? Promise.resolve(ANSWERS[game]) : never

const VERSION = '2026-06-18T09:12:44.000Z'
// A game's page in the Games screen.
const page = { width: 840 } as const

// A regulation game: the margin as a step line, shaded on the side that leads, the lead changes
// dotted, and the counts the chart is made of.
export const Regulation = () => (
  <div style={page}>
    <GameFlowChart game={BOS_NYK} home="BOS" away="NYK" version={VERSION} />
  </div>
)

// An overtime: a fifth period on the axis, and the percentages over the longer game.
export const Overtime = () => (
  <div style={page}>
    <GameFlowChart game={DEN_MIN} home="DEN" away="MIN" version={VERSION} />
  </div>
)

// A game from before the play by play: the reason, never an empty chart.
export const BeforeThePlayByPlay = () => (
  <div style={page}>
    <GameFlowChart game={NO_PLAYS} home="CHI" away="ORL" version={VERSION} />
  </div>
)

// Until the read answers.
export const Waiting = () => (
  <div style={page}>
    <GameFlowChart game={WAITING} home="LAL" away="GSW" version={VERSION} />
  </div>
)

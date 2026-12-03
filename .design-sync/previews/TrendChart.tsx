import { TrendChart } from 'metis-ui'

// The panel the Trends screen draws the chart in.
const panel = {
  width: 840,
  background: 'var(--panel)',
  borderRadius: 10,
  padding: '12px 8px 4px',
  boxShadow: '0 0 0 1px var(--line)'
} as const

const pct = (v: number) => `${(v * 100).toFixed(1)}%`
const one = (v: number) => v.toFixed(1)
const label = (season: number) => `${season - 1}-${String(season % 100).padStart(2, '0')}`

/** The league's qualified pool each season: a median that drifts, with its spread around it. */
function league(
  seasons: number[],
  median: (i: number) => number,
  spread: number,
  from = seasons[0]
) {
  return seasons.map((season, i) => {
    if (season < from)
      return { season, n: 0, p10: null, p25: null, median: null, p75: null, p90: null }
    const m = median(i)
    const wobble = 1 + 0.06 * Math.sin(i * 1.7)
    return {
      season,
      n: 128 + ((i * 7) % 23),
      p10: m - spread * 1.9 * wobble,
      p25: m - spread * wobble,
      median: m,
      p75: m + spread * wobble,
      p90: m + spread * 2.1 * wobble
    }
  })
}

function subject(
  seasons: number[],
  values: (number | null)[],
  hollow: number[] = []
) {
  return seasons.map((season, i) => ({
    season,
    value: values[i],
    played: values[i] !== null,
    covered: true,
    qualified: values[i] !== null && !hollow.includes(season),
    pooled: true,
    rank: null,
    of: 0,
    percentile: null
  }))
}

const hover =
  (points: { season: number; value: number | null }[], format: (v: number) => string) =>
  (season: number) => {
    const p = points.find((x) => x.season === season)
    return p
      ? { title: label(season), lines: [p.value === null ? 'Did not play' : format(p.value)] }
      : null
  }

// Stephen Curry, true shooting: 2019-20 was five games, so it is charted hollow.
const CURRY_SEASONS = Array.from({ length: 17 }, (_, i) => 2010 + i)
const CURRY_TS = [
  0.568, 0.595, 0.605, 0.589, 0.61, 0.638, 0.669, 0.624, 0.675, 0.641, 0.557, 0.655, 0.601, 0.656,
  0.616, 0.618, 0.631
]
const curry = subject(CURRY_SEASONS, CURRY_TS, [2012, 2020])
const curryBand = league(CURRY_SEASONS, (i) => 0.538 + i * 0.0026, 0.022)

export const BySeason = () => (
  <div style={panel}>
    <TrendChart
      points={curry}
      band={curryBand}
      format={pct}
      label="True shooting percentage by season"
      coverage={null}
      hoverInfo={hover(curry, pct)}
    />
  </div>
)

// LeBron James, drives per game: tracking starts in 2013-14, ten seasons into the span.
const JAMES_SEASONS = Array.from({ length: 19 }, (_, i) => 2008 + i)
const JAMES_DRIVES = [
  null, null, null, null, null, null, 8.6, 9.4, 10.1, 11.9, 12.8, 11.2, 12.4, 10.3, 9.7, 9.9, 10.6,
  8.8, 7.9
]
const james = subject(JAMES_SEASONS, JAMES_DRIVES).map((p) => ({ ...p, covered: p.season >= 2014 }))
const jamesBand = league(JAMES_SEASONS, (i) => 4.6 + i * 0.09, 1.9, 2014)

export const MetricStartsInsideTheSpan = () => (
  <div style={panel}>
    <TrendChart
      points={james}
      band={jamesBand}
      format={one}
      label="Drives by season"
      coverage={{ season: 2014, note: 'Tracked from 2013-14' }}
      hoverInfo={hover(james, one)}
    />
  </div>
)

// Trae Young, turnover percentage: lower is better, so the axis runs upside down.
const YOUNG_SEASONS = Array.from({ length: 8 }, (_, i) => 2019 + i)
const YOUNG_TOV = [0.176, 0.162, 0.158, 0.148, 0.152, 0.167, 0.171, 0.155]
const young = subject(YOUNG_SEASONS, YOUNG_TOV)
const youngBand = league(YOUNG_SEASONS, (i) => 0.128 - i * 0.0008, 0.016)

export const LowerIsBetter = () => (
  <div style={panel}>
    <TrendChart
      points={young}
      band={youngBand}
      format={pct}
      label="Turnover percentage by season"
      flip
      coverage={null}
      hoverInfo={hover(young, pct)}
    />
  </div>
)

// Klay Thompson, three-point percentage: two seasons lost to injury are a gap, not a zero.
const THOMPSON_SEASONS = Array.from({ length: 15 }, (_, i) => 2012 + i)
const THOMPSON_3P = [
  0.414, 0.401, 0.417, 0.439, 0.425, 0.414, 0.44, 0.402, null, null, 0.385, 0.412, 0.387, 0.391,
  0.378
]
const thompson = subject(THOMPSON_SEASONS, THOMPSON_3P, [2022])
const thompsonBand = league(THOMPSON_SEASONS, (i) => 0.352 + i * 0.0009, 0.021)

export const SeasonsNotPlayed = () => (
  <div style={panel}>
    <TrendChart
      points={thompson}
      band={thompsonBand}
      format={pct}
      label="Three-point percentage by season"
      coverage={null}
      hoverInfo={hover(thompson, pct)}
    />
  </div>
)

export const NothingToChart = () => (
  <div style={panel}>
    <TrendChart
      points={subject([2009, 2010, 2011, 2012], [null, null, null, null])}
      band={league([2009, 2010, 2011, 2012], () => 0, 0, 2014)}
      format={one}
      label="Drives by season"
      coverage={{ season: 2014, note: 'Tracked from 2013-14' }}
      hoverInfo={() => null}
    />
  </div>
)

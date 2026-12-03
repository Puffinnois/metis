import { RatingHistoryChart } from 'metis-ui'

// The predictive tab of a player's page: the chart takes the page's width.
const page = { width: 840 } as const

const IMPACT_NOTES = [
  'The points per 100 possessions SportsDataverse expects the player to add, offence and defence, on each date from the games before it: its own estimate, not a box score.',
  'Weekly, from opening night to early April of each regular season, 2006-07 on; no playoffs. The season under way appears once its file is published.',
  'A box prior moves toward what the games show, so early-season points lean on earlier seasons.'
]
const DARKO_NOTES = [
  "Kostya Medvedovsky's DARKO DPM, the points per 100 possessions it expects the player to add, as published on darko.app on each board's date.",
  "From the boards this copy's owner downloaded by hand and imported (D55): a point per board, nothing before the first import. The site offers no history download."
]

/** A small seeded generator, so the weeks wander the same way on every render. */
function seeded(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

const iso = (d: Date): string => d.toISOString().slice(0, 10)

/** A weekly series: 24 Mondays a season from late October, drifting toward the season's level. */
function weekly(levels: Record<number, number>, seed: number) {
  const next = seeded(seed)
  const seasons = Object.keys(levels).map(Number)
  let value = levels[seasons[0]] - 0.8
  return seasons.flatMap((season) => {
    const day = new Date(Date.UTC(season - 1, 9, 27))
    let possessions = 0
    return Array.from({ length: 24 }, () => {
      value += (levels[season] - value) * 0.18 + (next() - 0.5) * 0.5
      possessions += 205 + Math.round(next() * 40)
      const offense = value * 0.74 + (next() - 0.5) * 0.2
      const last = new Date(day)
      last.setUTCDate(last.getUTCDate() - 1)
      const point = {
        date: iso(day),
        season,
        total: Number(value.toFixed(2)),
        offense: Number(offense.toFixed(2)),
        defense: Number((value - offense).toFixed(2)),
        possessions,
        lastGame: iso(last)
      }
      day.setUTCDate(day.getUTCDate() + 7)
      return point
    })
  })
}

const impact = (levels: Record<number, number>, seed: number) => ({
  id: 'sdv_expected_impact',
  label: 'Expected impact (SportsDataverse)',
  maker: 'SportsDataverse',
  unit: 'rating',
  grain: 'weekly',
  points: weekly(levels, seed),
  notes: IMPACT_NOTES
})

const darko = (boards: [string, number, number][]) => ({
  id: 'darko_dpm',
  label: 'DPM (DARKO)',
  maker: 'Kostya Medvedovsky (DARKO)',
  unit: 'rating',
  grain: 'snapshot',
  points: boards.map(([date, total, offense]) => ({
    date,
    season: 2027,
    total,
    offense,
    defense: Number((total - offense).toFixed(1)),
    possessions: null,
    lastGame: null
  })),
  notes: DARKO_NOTES
})

// Nikola Jokić: eight seasons of the weekly series, and this season's DARKO boards as imported.
const JOKIC = {
  playerId: '203999',
  series: [
    impact(
      { 2019: 4.6, 2020: 4.9, 2021: 7.4, 2022: 8.6, 2023: 8.1, 2024: 8.4, 2025: 8.9, 2026: 8.2 },
      11
    ),
    darko([
      ['2026-10-26', 7.6, 5.9],
      ['2026-11-09', 7.9, 6.1],
      ['2026-11-23', 8.3, 6.4]
    ])
  ],
  reason: null
}

export const Career = () => (
  <div style={page}>
    <RatingHistoryChart history={JOKIC} season={2027} latest={2027} />
  </div>
)

// A second-year player in their first charted season: one season is drawn by the week, its points marked.
const CASTLE = {
  playerId: '1642264',
  series: [impact({ 2026: 0.9 }, 5)],
  reason: null
}

export const OneSeason = () => (
  <div style={page}>
    <RatingHistoryChart history={CASTLE} season={2026} latest={2026} />
  </div>
)

// Only two DARKO boards imported: each is labelled where it stands, with its value and date.
const FLAGG = {
  playerId: '1642843',
  series: [
    darko([
      ['2026-11-03', 1.4, 0.5],
      ['2026-11-24', 1.9, 0.8]
    ])
  ],
  reason: null
}

export const TwoImports = () => (
  <div style={page}>
    <RatingHistoryChart history={FLAGG} season={2027} latest={2027} />
  </div>
)

export const NoneForThePlayer = () => (
  <div style={page}>
    <RatingHistoryChart
      history={{
        playerId: '1643001',
        series: [],
        reason: 'No rating over time is published for this player.'
      }}
      season={2027}
      latest={2027}
    />
  </div>
)

export const Loading = () => (
  <div style={page}>
    <RatingHistoryChart history={null} season={2027} latest={2027} />
  </div>
)

export const ReadFailed = () => (
  <div style={page}>
    <RatingHistoryChart
      history={null}
      error="The stats database is busy with a refresh. Try again in a moment."
      season={2027}
      latest={2027}
    />
  </div>
)

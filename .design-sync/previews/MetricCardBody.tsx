import { MetricCardBody } from 'metis-ui'

const tsPct = {
  id: 'ts_pct',
  label: 'True shooting percentage',
  short: 'TS%',
  description:
    'Points per true shooting attempt, halved. Counts threes and free throws, and can pass 100 % in a small sample.',
  family: 'shooting',
  categories: ['shooting.efficiency', 'offense.shooting'],
  entity: 'player',
  kind: 'derived',
  aggregation: 'ratio',
  unit: 'pct',
  decimals: 1,
  direction: 'higher',
  minSample: 500,
  sources: ["The NBA's box scores"],
  firstSeason: 1997,
  tier: 'core',
  grains: ['game', 'season'],
  sampleLabel: 'field-goal attempts',
  qualifyLabel: 'field-goal attempts',
  stability: {
    yearToYear: 0.58,
    pairs: 3412,
    splitHalf: 0.71,
    halfPairs: 4120,
    prior: 187,
    reliability: 'medium',
    firstSeason: 1997,
    lastSeason: 2025,
    reason: null
  }
}

const pts = {
  id: 'pts',
  label: 'Points',
  short: 'PTS',
  description: 'Points scored.',
  family: 'traditional',
  categories: ['scoring.points', 'offense.scoring'],
  entity: 'player',
  kind: 'recorded',
  aggregation: 'sum',
  unit: 'count',
  decimals: 0,
  direction: 'higher',
  minSample: 58,
  qualifyBy: 'games',
  sources: ["The NBA's box scores"],
  firstSeason: 1997,
  tier: 'core',
  grains: ['game', 'season'],
  sampleLabel: 'games',
  qualifyLabel: 'games',
  stability: {
    yearToYear: 0.87,
    pairs: 5236,
    splitHalf: 0.96,
    halfPairs: 6018,
    prior: null,
    reliability: 'high',
    firstSeason: 1997,
    lastSeason: 2025,
    reason: null
  }
}

const fg3Pct = {
  id: 'fg3_pct',
  label: 'Three-point percentage',
  short: '3P%',
  description: 'Threes made per attempt.',
  family: 'traditional',
  categories: ['shooting.threes', 'offense.shooting'],
  entity: 'player',
  kind: 'recorded',
  aggregation: 'ratio',
  unit: 'pct',
  decimals: 1,
  direction: 'higher',
  minSample: 82,
  qualifyBy: 'fg3m',
  sources: ["The NBA's box scores"],
  firstSeason: 1997,
  tier: 'core',
  grains: ['game', 'season'],
  sampleLabel: 'three-point attempts',
  qualifyLabel: 'threes made',
  stability: {
    yearToYear: 0.31,
    pairs: 2874,
    splitHalf: 0.44,
    halfPairs: 3390,
    prior: 242,
    reliability: 'low',
    firstSeason: 1997,
    lastSeason: 2025,
    reason: null
  }
}

const dpm = {
  id: 'darko_dpm',
  label: 'DPM (DARKO)',
  short: 'DPM DARKO',
  description:
    'Daily plus-minus: the points per 100 possessions DARKO expects the player to add over an average one, offence and defence together.',
  family: 'darko',
  categories: ['impact.pm_models', 'predictive.player_projections'],
  entity: 'player',
  kind: 'model',
  aggregation: 'ratio',
  unit: 'rating',
  decimals: 1,
  direction: 'higher',
  sources: ['DARKO (Kostya Medvedovsky, darko.app)'],
  firstSeason: 1997,
  tier: 'extended',
  grains: ['season'],
  sampleLabel: 'DARKO boards',
  qualifyLabel: 'DARKO boards',
  stability: null
}

const card = {
  display: 'inline-block',
  padding: 12,
  borderRadius: 10,
  background: 'var(--panel)',
  boxShadow: '0 0 0 1px var(--line)'
} as const

export const Rate = () => (
  <div style={card}>
    <MetricCardBody info={tsPct} />
  </div>
)

export const CountWithGamesMinimum = () => (
  <div style={card}>
    <MetricCardBody info={pts} />
  </div>
)

export const LowStability = () => (
  <div style={card}>
    <MetricCardBody info={fg3Pct} />
  </div>
)

export const NotMeasured = () => (
  <div style={card}>
    <MetricCardBody info={dpm} />
  </div>
)

// Why the column is empty in this scope.
export const MissingInScope = () => (
  <div style={card}>
    <MetricCardBody info={dpm} missing="DARKO publishes whole seasons: no value for a date range." />
  </div>
)

import { MetricHover, StabilityMark } from 'metis-ui'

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

// The card opens on hover; these are the triggers at rest, as the screens wrap them.

// A leaderboard's column head.
export const ColumnHead = () => (
  <div
    style={{
      display: 'flex',
      gap: 28,
      padding: '8px 12px',
      borderBottom: '1px solid var(--line)',
      fontSize: 11.5,
      fontWeight: 600,
      color: 'var(--fg-2)'
    }}
  >
    {[pts, tsPct, fg3Pct].map((m) => (
      <MetricHover key={m.id} info={m}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'default' }}>
          {m.short}
          <StabilityMark info={m} />
        </span>
      </MetricHover>
    ))}
  </div>
)

// A stat line's label on a player's page, with the mark after it.
export const StatLineLabel = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: 260, fontSize: 12.5 }}>
    {[
      { m: tsPct, value: '64.7%' },
      { m: fg3Pct, value: '38.9%' },
      { m: dpm, value: '+6.8' }
    ].map(({ m, value }) => (
      <div key={m.id} style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
        <MetricHover info={m}>
          <span style={{ color: 'var(--fg)', cursor: 'default' }}>{m.label}</span>
        </MetricHover>
        <span style={{ color: 'var(--fg-3)', alignSelf: 'center', display: 'inline-flex' }}>
          <StabilityMark info={m} />
        </span>
        <span
          style={{
            marginLeft: 'auto',
            fontFamily: 'var(--font-mono)',
            color: 'var(--fg)'
          }}
        >
          {value}
        </span>
      </div>
    ))}
  </div>
)

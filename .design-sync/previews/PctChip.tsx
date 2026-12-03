import { PctChip } from 'metis-ui'

const row = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 } as const
const line = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  width: 236,
  fontSize: 11.5,
  color: 'var(--fg-2)'
} as const
const value = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  fontFamily: 'var(--font-mono)',
  color: 'var(--fg)'
} as const

// Green at 75 and over, plain between, red at 25 and under.
export const Percentiles = () => (
  <div style={row}>
    {[99, 88, 75, 61, 50, 38, 25, 12, 1].map((p) => (
      <PctChip key={p} percentile={p} qualified />
    ))}
  </div>
)

// Below the qualifier a row has no percentile: NQ. A metric that is not ranked reads as a dash.
export const NoPercentile = () => (
  <div style={row}>
    <PctChip percentile={null} qualified={false} />
    <PctChip percentile={null} qualified />
  </div>
)

// As a dot's hover card and the chart's table write a value: the number, then its percentile.
export const BesideAValue = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <span style={line}>
      Usage percentage
      <span style={value}>
        33.8%
        <PctChip percentile={97} qualified />
      </span>
    </span>
    <span style={line}>
      True shooting percentage
      <span style={value}>
        65.1%
        <PctChip percentile={91} qualified />
      </span>
    </span>
    <span style={line}>
      Turnover percentage
      <span style={value}>
        14.9%
        <PctChip percentile={18} qualified />
      </span>
    </span>
    <span style={line}>
      Assist percentage
      <span style={value}>
        31.2%
        <PctChip percentile={null} qualified={false} />
      </span>
    </span>
  </div>
)

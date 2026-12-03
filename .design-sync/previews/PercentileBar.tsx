import { PercentileBar } from 'metis-ui'

// A stat line gives the bar 110 to 150 px, with 13 px either side for the pill.
const cell = { width: 150, padding: '0 13px' } as const
const label = { fontSize: 12.5, color: 'var(--fg-2)' } as const
const grid = {
  display: 'grid',
  gridTemplateColumns: '170px 176px',
  alignItems: 'center',
  columnGap: 14,
  rowGap: 10
} as const

const Row = ({ name, percentile, neutral }: { name: string; percentile: number; neutral?: boolean }) => (
  <>
    <span style={label}>{name}</span>
    <div style={cell}>
      <PercentileBar percentile={percentile} neutral={neutral} />
    </div>
  </>
)

export const Elite = () => (
  <div style={cell}>
    <PercentileBar percentile={97} />
  </div>
)

export const Average = () => (
  <div style={cell}>
    <PercentileBar percentile={52} />
  </div>
)

export const Poor = () => (
  <div style={cell}>
    <PercentileBar percentile={8} />
  </div>
)

export const NoBetterSide = () => (
  <div style={cell}>
    <PercentileBar percentile={71} neutral />
  </div>
)

export const AcrossTheScale = () => (
  <div style={grid}>
    <Row name="Points" percentile={99} />
    <Row name="True shooting" percentile={84} />
    <Row name="Assists" percentile={66} />
    <Row name="Rebounds" percentile={50} />
    <Row name="Three-point percentage" percentile={34} />
    <Row name="Turnovers" percentile={15} />
    <Row name="Blocks" percentile={2} />
    <Row name="Usage (no better side)" percentile={93} neutral />
  </div>
)

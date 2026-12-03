import { StatsButton } from 'metis-ui'

const row = { display: 'flex', alignItems: 'center', gap: 8 } as const
const count = { fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--fg-3)' } as const

export const Default = () => (
  <div style={row}>
    <StatsButton title="Compare side by side with other players or teams">Compare</StatsButton>
  </div>
)

export const WithCount = () => (
  <div style={row}>
    <StatsButton title="Choose the columns">
      Columns
      <span style={count}>12</span>
    </StatsButton>
    <StatsButton title="Filter the rows by who they are or what they did">
      Filters
      <span style={count}>2</span>
    </StatsButton>
  </div>
)

export const Toolbar = () => (
  <div style={row}>
    <StatsButton title="Choose the columns">
      Columns
      <span style={count}>9</span>
    </StatsButton>
    <StatsButton title="Saved views">Views</StatsButton>
    <StatsButton title="Save the table as a CSV file">CSV</StatsButton>
  </div>
)

export const Disabled = () => (
  <div style={row}>
    <StatsButton title="Save the table as a CSV file" disabled>
      CSV
    </StatsButton>
  </div>
)

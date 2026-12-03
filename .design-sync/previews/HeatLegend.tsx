import { HeatLegend } from 'metis-ui'

// The leaderboard's footer: notes on the left, the legend on the right, in the footer's small grey type.
const footer = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 16,
  width: 640,
  fontSize: 12,
  color: 'var(--fg-3)'
} as const

export const Legend = () => (
  <div style={{ fontSize: 12, color: 'var(--fg-3)' }}>
    <HeatLegend />
  </div>
)

export const InTheLeaderboardFooter = () => (
  <div style={footer}>
    <span>312 of 569 players qualify · 1,000 minutes over 82 games</span>
    <HeatLegend />
  </div>
)

import { PickSwatch } from 'metis-ui'

const row = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 } as const
const pick = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  fontSize: 12.5,
  fontWeight: 500,
  color: 'var(--fg)'
} as const

// The chart's picks, in the order they were shift-clicked: Compare's three slots.
export const ThreePicks = () => (
  <div style={row}>
    {['S. Gilgeous-Alexander', 'N. Jokić', 'L. Dončić'].map((name, slot) => (
      <span key={name} style={pick}>
        <PickSwatch slot={slot} />
        {name}
      </span>
    ))}
  </div>
)

export const TeamPicks = () => (
  <div style={row}>
    {['Oklahoma City Thunder', 'Boston Celtics'].map((name, slot) => (
      <span key={name} style={pick}>
        <PickSwatch slot={slot} />
        {name}
      </span>
    ))}
  </div>
)

// In the chart's table, a picked row carries its swatch before the name.
export const InATableRow = () => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: '32px 220px 48px',
      alignItems: 'center',
      gap: 12,
      fontSize: 13,
      color: 'var(--fg)'
    }}
  >
    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--fg-3)' }}>1</span>
    <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 500 }}>
      <PickSwatch slot={1} />
      Nikola Jokić
    </span>
    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, fontWeight: 600, color: 'var(--fg-2)' }}>
      DEN
    </span>
  </div>
)

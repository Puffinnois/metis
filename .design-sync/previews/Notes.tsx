import { Notes } from 'metis-ui'

const box = { width: 520 } as const

export const OneNote = () => (
  <div style={box}>
    <Notes notes={['Possessions are estimated from the box score.']} />
  </div>
)

export const Several = () => (
  <div style={box}>
    <Notes
      notes={[
        '142 of 487 players qualify: at least 58 games or 1,400 minutes.',
        'Tracking stats are tracked from 2013-14.',
        'Percentiles are among qualified guards in 2025-26.'
      ]}
    />
  </div>
)

export const UnderATable = () => (
  <div style={{ ...box, display: 'flex', flexDirection: 'column', gap: 10 }}>
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '1fr 60px 60px',
        fontFamily: 'var(--font-mono)',
        fontSize: 12.5,
        color: 'var(--fg)',
        borderTop: '1px solid var(--fg-3)',
        borderBottom: '1px solid var(--line-2)',
        height: 34,
        alignItems: 'center'
      }}
    >
      <span style={{ fontFamily: 'var(--font-sans)', fontWeight: 500 }}>2020-21</span>
      <span style={{ textAlign: 'right' }}>72</span>
      <span style={{ textAlign: 'right' }}>26.4</span>
    </div>
    <Notes
      notes={[
        'The 2020-21 season was 72 games for every team, not 82.',
        'Play-in games are not counted in the regular season.'
      ]}
    />
  </div>
)

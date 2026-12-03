import { ResultChip } from 'metis-ui'

const mono = { fontFamily: 'var(--font-mono)', fontSize: 12.5 } as const

export const Win = () => (
  <div style={mono}>
    <ResultChip result="W" score="W 118-109" />
  </div>
)

export const Loss = () => (
  <div style={mono}>
    <ResultChip result="L" score="L 101-112" />
  </div>
)

export const NotPlayed = () => (
  <div style={mono}>
    <ResultChip result={null} score={null} />
  </div>
)

const games = [
  { date: 'Nov 27', opponent: 'vs DEN', result: 'W', score: 'W 121-114' },
  { date: 'Nov 29', opponent: '@ MIN', result: 'L', score: 'L 98-107' },
  { date: 'Dec 1', opponent: 'vs LAL', result: 'W', score: 'W 126-120' },
  { date: 'Dec 3', opponent: '@ PHX', result: null, score: null }
] as const

export const InASchedule = () => (
  <div style={{ ...mono, width: 300, display: 'flex', flexDirection: 'column' }}>
    {games.map((g) => (
      <div
        key={g.date}
        style={{
          display: 'grid',
          gridTemplateColumns: '64px 1fr auto',
          alignItems: 'center',
          height: 34,
          borderBottom: '1px solid var(--line-2)',
          color: 'var(--fg)'
        }}
      >
        <span style={{ color: 'var(--fg-2)' }}>{g.date}</span>
        <span>{g.opponent}</span>
        <ResultChip result={g.result} score={g.score} />
      </div>
    ))}
  </div>
)

import { useState } from 'react'
import { StatsSelect } from 'metis-ui'

const row = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 } as const
const note = { fontSize: 12.5, color: 'var(--fg-3)' } as const

const seasons = [2026, 2025, 2024, 2023, 2022].map((s) => ({
  value: s,
  label: `${s - 1}-${String(s).slice(2)}`
}))

export const Season = () => {
  const [season, setSeason] = useState(2026)
  return <StatsSelect title="Season" value={season} options={seasons} onChange={setSeason} />
}

export const SeasonType = () => {
  const [type, setType] = useState('playoffs')
  return (
    <StatsSelect
      title="Season type"
      value={type}
      options={[
        { value: 'regular', label: 'Regular season' },
        { value: 'play-in', label: 'Play-in' },
        { value: 'playoffs', label: 'Playoffs' },
        { value: 'counted', label: 'Regular season and after' }
      ]}
      onChange={setType}
    />
  )
}

export const LastGames = () => {
  const [n, setN] = useState(10)
  const [of, setOf] = useState('appearances')
  return (
    <div style={row}>
      <span style={note}>Last</span>
      <StatsSelect
        title="How many games"
        value={n}
        options={[5, 10, 15, 20, 30].map((x) => ({ value: x, label: String(x) }))}
        onChange={setN}
      />
      <StatsSelect
        title="Whose games"
        value={of}
        options={[
          { value: 'appearances', label: 'Their games' },
          { value: 'team', label: "Their team's games" }
        ]}
        onChange={setOf}
      />
    </div>
  )
}

// The smaller select a filter's condition uses for its operator.
export const Compact = () => {
  const [op, setOp] = useState('atLeast')
  return (
    <div style={row}>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--fg)' }}>Points</span>
      <StatsSelect
        title="How Points compares"
        value={op}
        options={[
          { value: 'atLeast', label: 'at least' },
          { value: 'atMost', label: 'at most' },
          { value: 'between', label: 'between' },
          { value: 'hasValue', label: 'is known' }
        ]}
        onChange={setOp}
        className="h-6 text-[12px]"
      />
    </div>
  )
}

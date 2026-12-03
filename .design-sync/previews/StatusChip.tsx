import { StatusChip } from 'metis-ui'

const title =
  'The NBA’s latest official injury report for the game of Dec 2. A status as published, not a prediction of whether they play.'

const tag = (status: string, tone: string, reason: string) => ({
  status,
  tone,
  text: [status, reason, 'report of Dec 1'].filter(Boolean).join(' · '),
  title
})

const out = tag('Out', 'bad', 'left ankle sprain')
const doubtful = tag('Doubtful', 'bad', 'right hamstring strain')
const questionable = tag('Questionable', 'warn', 'low back soreness')
const probable = tag('Probable', 'good', 'left knee soreness')
const available = tag('Available', 'good', 'return to competition reconditioning')
const other = tag('Not With Team', 'neutral', 'personal reasons')

const column = { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 } as const

// The full line, as a player's header shows it.
export const FullLine = () => (
  <div style={column}>
    <StatusChip tag={out} />
    <StatusChip tag={doubtful} />
    <StatusChip tag={questionable} />
    <StatusChip tag={probable} />
    <StatusChip tag={available} />
    <StatusChip tag={other} />
  </div>
)

// Just the status, as a team's roster table shows it; the line is the hover.
export const Compact = () => (
  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
    <StatusChip tag={out} compact />
    <StatusChip tag={doubtful} compact />
    <StatusChip tag={questionable} compact />
    <StatusChip tag={probable} compact />
    <StatusChip tag={available} compact />
    <StatusChip tag={other} compact />
  </div>
)

export const InARosterRow = () => (
  <div style={{ width: 380, fontSize: 13, color: 'var(--fg)' }}>
    {[
      { name: 'Chet Holmgren', pos: 'C', tag: questionable },
      { name: 'Jalen Williams', pos: 'F', tag: out },
      { name: 'Luguentz Dort', pos: 'G', tag: probable }
    ].map((r) => (
      <div
        key={r.name}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          height: 34,
          borderBottom: '1px solid var(--line-2)'
        }}
      >
        <span style={{ fontWeight: 500 }}>{r.name}</span>
        <StatusChip tag={r.tag} compact />
        <span
          style={{
            marginLeft: 'auto',
            fontFamily: 'var(--font-mono)',
            fontSize: 11.5,
            color: 'var(--fg-3)'
          }}
        >
          {r.pos}
        </span>
      </div>
    ))}
  </div>
)

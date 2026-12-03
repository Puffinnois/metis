import { SectionHead } from 'metis-ui'

const box = { width: 560 } as const

export const TitleOnly = () => (
  <div style={box}>
    <SectionHead title="Assist network" />
  </div>
)

export const WithNote = () => (
  <div style={box}>
    <SectionHead title="Game flow" note="The margin through the game, from the play by play" />
  </div>
)

export const WithCounts = () => (
  <div style={box}>
    <SectionHead
      title="Highs"
      note="Regular season · 68 games in 2025-26, 512 in the career"
    />
  </div>
)

export const AboveText = () => (
  <div style={{ ...box, display: 'flex', flexDirection: 'column', gap: 10 }}>
    <SectionHead title="Shot chart" />
    <p style={{ margin: 0, fontSize: 12.5, color: 'var(--fg-3)' }}>
      Shot locations are tracked from 1996-97.
    </p>
  </div>
)

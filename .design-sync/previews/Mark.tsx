import { Mark, VersionTag } from 'metis-ui'

export const Alone = () => <Mark />

export const InTheWordmark = () => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
    <Mark />
    <span
      style={{
        fontFamily: "'Barlow Condensed', 'Arial Narrow', sans-serif",
        fontWeight: 800,
        fontSize: 20,
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
        lineHeight: 1
      }}
    >
      Metis
    </span>
    <VersionTag version="1.4.0" />
  </div>
)

import { Initials } from 'metis-ui'

const row = { display: 'flex', alignItems: 'center', gap: 14 } as const

export const Default = () => <Initials name="Shai Gilgeous-Alexander" />

export const Sizes = () => (
  <div style={row}>
    <Initials name="A'ja Wilson" size={28} />
    <Initials name="A'ja Wilson" size={40} />
    <Initials name="A'ja Wilson" size={64} />
    <Initials name="A'ja Wilson" size={88} />
  </div>
)

export const OneName = () => <Initials name="Nenê" />

export const BesideAName = () => (
  <div style={row}>
    <Initials name="Nikola Jokić" size={48} />
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={{ fontSize: 18, fontWeight: 600, color: 'var(--fg)' }}>Nikola Jokić</span>
      <span style={{ fontSize: 12.5, color: 'var(--fg-3)' }}>C · Denver Nuggets · 2025-26</span>
    </div>
  </div>
)

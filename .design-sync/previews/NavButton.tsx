import { NavButton } from 'metis-ui'

const row = { display: 'flex', alignItems: 'center', gap: 6 } as const
const step = (): void => {}

const Chevron = ({ d }: { d: string }) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
)
const Left = () => <Chevron d="m15 18-6-6 6-6" />
const Right = () => <Chevron d="m9 18 6-6-6-6" />

export const PreviousAndNext = () => (
  <div style={row}>
    <NavButton title="Previous team" onClick={step}>
      <Left />
    </NavButton>
    <NavButton title="Next team" onClick={step}>
      <Right />
    </NavButton>
  </div>
)

export const AroundADay = () => (
  <div style={row}>
    <NavButton title="The day before" onClick={step}>
      <Left />
    </NavButton>
    <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--fg)', padding: '0 4px' }}>
      Tue 1 Dec 2026
    </span>
    <NavButton title="The day after" onClick={step}>
      <Right />
    </NavButton>
  </div>
)

export const LastDay = () => (
  <div style={row}>
    <NavButton title="The day before" onClick={step}>
      <Left />
    </NavButton>
    <NavButton title="The day after" onClick={step} disabled>
      <Right />
    </NavButton>
  </div>
)

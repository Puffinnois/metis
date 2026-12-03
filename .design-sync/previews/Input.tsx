import { Input } from 'metis-ui'

const box = { width: 280 } as const

export const Placeholder = () => (
  <div style={box}>
    <Input placeholder="Search players and teams" />
  </div>
)

export const Filled = () => (
  <div style={box}>
    <Input defaultValue="Nikola Jokić" />
  </div>
)

export const Invalid = () => (
  <div style={box}>
    <Input aria-invalid defaultValue="minutes > abc" />
  </div>
)

export const Disabled = () => (
  <div style={box}>
    <Input disabled placeholder="View name" />
  </div>
)

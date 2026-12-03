import { Button } from 'metis-ui'

const row = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 } as const

export const Variants = () => (
  <div style={row}>
    <Button>Refresh data</Button>
    <Button variant="secondary">Compare</Button>
    <Button variant="outline">Export</Button>
    <Button variant="ghost">Cancel</Button>
    <Button variant="link">Release notes</Button>
    <Button variant="destructive">Delete view</Button>
  </div>
)

export const Sizes = () => (
  <div style={row}>
    <Button size="xs">Extra small</Button>
    <Button size="sm">Small</Button>
    <Button>Default</Button>
    <Button size="lg">Large</Button>
  </div>
)

export const Disabled = () => (
  <div style={row}>
    <Button disabled>Update &amp; restart</Button>
    <Button variant="outline" disabled>
      Later
    </Button>
  </div>
)

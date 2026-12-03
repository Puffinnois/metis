import { Badge } from 'metis-ui'

export const Variants = () => (
  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
    <Badge>Regular season</Badge>
    <Badge variant="secondary">Playoffs</Badge>
    <Badge variant="outline">Tracked from 2013-14</Badge>
    <Badge variant="destructive">Load failed</Badge>
    <Badge variant="ghost">Per game</Badge>
    <Badge variant="link">2025-26</Badge>
  </div>
)

export const AsLink = () => (
  <Badge asChild variant="outline">
    <a href="#standings">Western Conference</a>
  </Badge>
)

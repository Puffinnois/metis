import {
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from 'metis-ui'

export const WithHeaderAndFooter = () => (
  <Card style={{ width: 360 }}>
    <CardHeader>
      <CardTitle>NBA data</CardTitle>
      <CardDescription>Seasons 1996-97 to 2025-26, refreshed daily.</CardDescription>
      <CardAction>
        <Button variant="outline" size="sm">
          Refresh
        </Button>
      </CardAction>
    </CardHeader>
    <CardContent>
      <p style={{ margin: 0, fontSize: 14 }}>
        Old seasons are fetched once and sealed. The current season is checked every day.
      </p>
    </CardContent>
    <CardFooter>
      <span style={{ fontSize: 12, color: 'var(--fg-3)' }}>Last refresh: today, 06:12</span>
    </CardFooter>
  </Card>
)

export const ContentOnly = () => (
  <Card style={{ width: 360 }}>
    <CardContent>
      <div style={{ fontSize: 12, color: 'var(--fg-3)' }}>True shooting</div>
      <div style={{ fontSize: 28, fontWeight: 600 }}>64.7%</div>
    </CardContent>
  </Card>
)

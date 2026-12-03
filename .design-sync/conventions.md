# Building with Metis

Metis is a basketball statistics desktop app (NBA, WNBA, NCAA). These are its real components, compiled
from the app. The look is dense, quiet and numeric: 13 px text, tabular numbers, hairline rules, one
accent (cobalt), colour only where it carries a meaning.

## Setup

- No provider is needed for most components. Load the stylesheet and the bundle; `body` then gets the
  app's base (`--paper` background, `--fg` text, 13 px Geist, tabular numbers).
- **Theme**: light is the default. Put `class="dark"` on `<html>` (or any ancestor) for the dark palette.
- **Favourites**: stars and gold marks (`FavouriteStar`, `FavouriteName`, starred rows in tables and
  charts) draw only inside `<Metis.FavouritesContext.Provider value={{ players, teams, isFavourite,
  toggle, all, ready }}>`. Without it they render nothing, which is fine for a design with no favourites.
- **Data**: some components read their own data when they mount, through `window.api` (the app's bridge):
  `ShotChart`, `AssistNetwork`, `GameFlowChart`, `PlayerHighs`, `CareerStrip`, `CategorySections`,
  `LeagueMenu`, `StatsNav`, `FirstRunLeagues`. Outside the app a stand-in bridge answers nothing, so
  they stay in their waiting state. To show one with data, assign the call before rendering, with the
  shape its README shows: `window.api.stats.shots = async () => shots`. Never replace `window.api`
  itself. Prefer the components that take data as props (`MiniTable`, `LeaderTable`, `StatSections`,
  `GameChart`, `TrendChart`, `Scatter`) when a design only needs to show numbers.
- `Scatter` takes its `scales` prop from `Metis.scales(domain, flip)`.
- Sub-parts are exported beside their parent and have no page of their own: `CardHeader`, `CardTitle`,
  `CardDescription`, `CardAction`, `CardContent`, `CardFooter`; `DialogContent`, `DialogHeader`,
  `DialogTitle`, `DialogDescription`, `DialogFooter`; `TableHeader`, `TableBody`, `TableFooter`,
  `TableRow`, `TableHead`, `TableCell`, `TableCaption`. See the parent's README for the composition.
- Icons are not exported. Draw a small inline SVG (16 px, `stroke="currentColor"`, 2 px stroke).

## Styling your own layout

**Use inline styles with the tokens. Do not write Tailwind classes of your own**: the stylesheet holds
only the classes the app itself uses, so a class you invent may not exist and fails silently. A
`className` passed to a component is safe only when a component README shows that exact class.

Tokens are CSS variables, the same names in both themes:

| Purpose | Tokens |
| --- | --- |
| Surfaces | `--paper` (page), `--panel` (cards, popovers), `--panel-2` (muted fill), `--hover`, `--sel` (selected row) |
| Rules | `--line`, `--line-2` (fainter) |
| Text | `--fg`, `--fg-2` (secondary), `--fg-3` (labels, notes), `--ink` (primary buttons) |
| Accent | `--cobalt`, `--on-cobalt`, `--cobalt-soft` |
| Meaning | `--good`, `--bad`, `--warn` and their soft fills `--good-s`, `--bad-s`, `--warn-s`; `--fav` (favourite gold) |
| Percentile shading | `--h1` `--h2` `--h3` (above average, green), `--l1` `--l2` `--l3` (below, red) |
| Chart series | `--s1`, `--s2`, `--s3` |
| Shape | `--radius` (8 px) |

Fonts are not variables at run time; write the family out:

- Text: `'Geist Variable', 'Segoe UI', system-ui, sans-serif`
- Numbers in tables, versions: `'Geist Mono Variable', ui-monospace, monospace`
- Condensed uppercase labels (pills, the wordmark): `'Barlow Condensed', 'Arial Narrow', sans-serif`,
  weight 600 to 800, `text-transform: uppercase`, letter-spacing about `0.06em`

Copy is short and states the fact ("Tracked from 2013-14", "No games of this type"). Seasons read
`2025-26`. Use they/them for players.

## Where the truth is

- `components/<Name>/README.md`: props and worked examples for each component. Read it before using one.
- `components/index.d.ts`: every component's props.
- `tokens.css` and `tokens.json`: the tokens and their values in both themes.
- `components/bundle.css`: the compiled stylesheet, if you need to check that a class exists.

## A small example

```jsx
const { Card, CardHeader, CardTitle, CardDescription, CardAction, CardContent, Button, Badge } = window.Metis

function DataCard() {
  return (
    <Card style={{ width: 360 }}>
      <CardHeader>
        <CardTitle>NBA data</CardTitle>
        <CardDescription>Seasons 1996-97 to 2025-26, refreshed daily.</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm">Refresh</Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--fg-2)' }}>
          <Badge variant="secondary">Regular season</Badge>
          <span style={{ fontSize: 12, color: 'var(--fg-3)' }}>Last refresh: today, 06:12</span>
        </div>
      </CardContent>
    </Card>
  )
}
```

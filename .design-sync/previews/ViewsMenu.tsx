import { useState } from 'react'
import { StatsButton, ViewsMenu } from 'metis-ui'

const board = (entity: string, tab: string): object => ({
  entity,
  tab,
  columns: ['gp', 'min', 'pts', 'fg3m', 'fg3_pct', 'ts_pct'],
  sort: { by: 'fg3_pct', dir: 'desc' },
  mode: 'perGame',
  qualifiedOnly: true,
  team: null
})

const saved = [
  {
    id: 1,
    name: 'Young shooters',
    board: board('player', 'G'),
    updatedAt: '2026-11-28T18:04:00Z'
  },
  { id: 2, name: 'Rim protectors', board: board('player', 'C'), updatedAt: '2026-11-21T09:30:00Z' },
  {
    id: 3,
    name: 'Defenses by opponent threes',
    board: board('team', 'defense'),
    updatedAt: '2026-11-17T20:12:00Z'
  }
]

function Menu({ start }: { start: typeof saved }) {
  const [views, setViews] = useState(start)
  return (
    <ViewsMenu
      views={views}
      onOpen={() => {}}
      onSave={async (name) => {
        setViews((list) => [
          ...list,
          { id: Date.now(), name, board: board('player', 'ALL'), updatedAt: '2026-12-02T12:00:00Z' }
        ])
      }}
      onDelete={async (view) => setViews((list) => list.filter((v) => v.id !== view.id))}
    />
  )
}

export const Closed = () => <Menu start={saved} />

// Where it sits: among the board's tools, at the right of its toolbar.
export const InTheToolbar = () => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
    <StatsButton title="Choose the columns">Columns</StatsButton>
    <Menu start={saved} />
    <StatsButton title="Save this table as CSV">CSV</StatsButton>
  </div>
)

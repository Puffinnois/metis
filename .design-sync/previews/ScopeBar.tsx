import { useState } from 'react'
import { ScopeBar } from 'metis-ui'

const seasons = [
  {
    season: 2026,
    firstDate: '2025-10-21',
    lastDate: '2026-04-12',
    types: [
      { type: 'regular', games: 1230 },
      { type: 'cup-final', games: 1 }
    ],
    teams: []
  },
  {
    season: 2025,
    firstDate: '2024-10-22',
    lastDate: '2025-06-22',
    types: [
      { type: 'regular', games: 1230 },
      { type: 'play-in', games: 6 },
      { type: 'playoffs', games: 84 },
      { type: 'all-star', games: 3 }
    ],
    teams: []
  },
  {
    season: 2024,
    firstDate: '2023-10-24',
    lastDate: '2024-06-17',
    types: [
      { type: 'regular', games: 1230 },
      { type: 'play-in', games: 6 },
      { type: 'playoffs', games: 82 }
    ],
    teams: []
  }
]

function Bar({ start, entity }: { start: object; entity?: 'player' | 'team' }) {
  const [scope, setScope] = useState(start)
  return <ScopeBar scope={scope} seasons={seasons} entity={entity} onChange={setScope} />
}

export const WholeSeason = () => (
  <Bar start={{ season: 2026, seasonType: 'regular', range: { kind: 'season' } }} />
)

export const Playoffs = () => (
  <Bar start={{ season: 2025, seasonType: 'playoffs', range: { kind: 'season' } }} />
)

export const DateRange = () => (
  <Bar
    start={{
      season: 2026,
      seasonType: 'regular',
      range: { kind: 'dates', from: '2026-01-01', to: '2026-02-12' }
    }}
  />
)

export const LastGamesOfAPlayer = () => (
  <Bar
    start={{
      season: 2026,
      seasonType: 'regular',
      range: { kind: 'last', n: 10, of: 'appearances' }
    }}
  />
)

export const LastGamesOfATeam = () => (
  <Bar
    entity="team"
    start={{ season: 2026, seasonType: 'regular', range: { kind: 'last', n: 15, of: 'team' } }}
  />
)

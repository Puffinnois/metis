import { useState } from 'react'
import { Segmented } from 'metis-ui'

const fit = { display: 'inline-flex' } as const

export const TotalsOrPerGame = () => {
  const [mode, setMode] = useState('per_game')
  return (
    <div style={fit}>
      <Segmented
        label="Totals or per game"
        value={mode}
        options={[
          { value: 'totals', label: 'Totals' },
          { value: 'per_game', label: 'Per game' },
          { value: 'per_36', label: 'Per 36' },
          { value: 'per_100', label: 'Per 100' }
        ]}
        onChange={setMode}
      />
    </div>
  )
}

export const PlayersOrTeams = () => {
  const [entity, setEntity] = useState('player')
  return (
    <div style={fit}>
      <Segmented
        label="Players or teams"
        value={entity}
        options={[
          { value: 'player', label: 'Players' },
          { value: 'team', label: 'Teams' }
        ]}
        onChange={setEntity}
      />
    </div>
  )
}

export const Position = () => {
  const [position, setPosition] = useState('G')
  return (
    <div style={fit}>
      <Segmented
        label="Position"
        value={position}
        options={[
          { value: 'ALL', label: 'All' },
          { value: 'G', label: 'G' },
          { value: 'F', label: 'F' },
          { value: 'C', label: 'C' }
        ]}
        onChange={setPosition}
      />
    </div>
  )
}

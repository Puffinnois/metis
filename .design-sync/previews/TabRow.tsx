import { useState } from 'react'
import { TabRow } from 'metis-ui'

const TEAM_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'players', label: 'Players' },
  { id: 'lineups', label: 'Lineups' },
  { id: 'splits', label: 'Splits' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'on_off', label: 'On/off' }
]

const EXPLORE_TABS = [
  { id: 'chart', label: 'Chart' },
  { id: 'compare', label: 'Compare' },
  { id: 'trends', label: 'Trends' }
]

export const TeamDashboard = () => {
  const [tab, setTab] = useState('overview')
  return (
    <div style={{ width: 640 }}>
      <TabRow label="Team dashboard" tabs={TEAM_TABS} value={tab} onChange={setTab} />
    </div>
  )
}

export const LaterTabSelected = () => {
  const [tab, setTab] = useState('splits')
  return (
    <div style={{ width: 640 }}>
      <TabRow label="Team dashboard" tabs={TEAM_TABS} value={tab} onChange={setTab} />
    </div>
  )
}

export const WithActions = () => {
  const [tab, setTab] = useState('chart')
  return (
    <div style={{ width: 640 }}>
      <TabRow label="Explore" tabs={EXPLORE_TABS} value={tab} onChange={setTab}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            marginBottom: 8,
            fontSize: 12.5,
            fontWeight: 500,
            color: 'var(--fg-2)',
            whiteSpace: 'nowrap'
          }}
        >
          <span>Trends →</span>
          <span>Compare →</span>
        </div>
      </TabRow>
    </div>
  )
}

export const Narrow = () => {
  const [tab, setTab] = useState('players')
  return (
    <div style={{ width: 300 }}>
      <TabRow label="Team dashboard" tabs={TEAM_TABS} value={tab} onChange={setTab} />
    </div>
  )
}

import { TeamChooser } from 'metis-ui'

const team = (id: string, code: string, name: string, conference: string) => ({
  value: id,
  id,
  code,
  name,
  conference
})

const TEAMS = [
  team('1610612737', 'ATL', 'Atlanta Hawks', 'East'),
  team('1610612738', 'BOS', 'Boston Celtics', 'East'),
  team('1610612743', 'DEN', 'Denver Nuggets', 'West'),
  team('1610612752', 'NYK', 'New York Knicks', 'East'),
  team('1610612760', 'OKC', 'Oklahoma City Thunder', 'West'),
  team('1610612757', 'POR', 'Portland Trail Blazers', 'West'),
  team('1610612759', 'SAS', 'San Antonio Spurs', 'West')
]
const ALL_TEAMS = { value: '', id: null, code: '', name: 'All teams', conference: null }
const keep = (): void => {}

const row = { display: 'flex', alignItems: 'center', gap: 8 } as const
const caption = { fontSize: 12, color: 'var(--fg-3)', width: 120 } as const

// A filter: the first row is every team, and the closed control reads the choice's code.
export const AsAFilter = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <div style={row}>
      <span style={caption}>Every team</span>
      <div style={{ width: 110, display: 'flex' }}>
        <TeamChooser title="Team" value="" choices={[ALL_TEAMS, ...TEAMS]} onChange={keep} className="w-[110px]" />
      </div>
    </div>
    <div style={row}>
      <span style={caption}>One team</span>
      <div style={{ width: 110, display: 'flex' }}>
        <TeamChooser
          title="Team"
          value="1610612760"
          choices={[ALL_TEAMS, ...TEAMS]}
          onChange={keep}
          className="w-[110px]"
        />
      </div>
    </div>
  </div>
)

// Nothing chosen yet: Trends asks for a team, Compare adds one.
export const Placeholder = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <TeamChooser
      title="Team"
      value={null}
      choices={TEAMS}
      onChange={keep}
      placeholder="Find a team"
      className="w-[240px]"
    />
    <TeamChooser title="Add a team" value={null} choices={TEAMS} onChange={keep} className="w-[240px]" />
  </div>
)

// A team the season's list lacks stays named: the Team page keeps a franchise through a move.
export const OwnLabel = () => (
  <TeamChooser
    title="Team"
    value="1610612760"
    choices={TEAMS.filter((t) => t.code !== 'OKC')}
    label="SEA"
    onChange={keep}
    className="h-[26px] font-mono"
  />
)

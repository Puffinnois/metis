import { FavouriteName, FavouritesContext } from 'metis-ui'

// The mark before a name is read from the favourites provider (`App.tsx` puts one above the shell).
function Starred({
  players = [],
  teams = [],
  children
}: {
  players?: string[]
  teams?: string[]
  children: React.ReactNode
}) {
  const p = new Set(players)
  const t = new Set(teams)
  const value = {
    players: p,
    teams: t,
    isFavourite: (kind: 'player' | 'team', id: string) => (kind === 'player' ? p : t).has(id),
    toggle: () => undefined,
    all: { nba: [], wnba: [], ncaam: [], ncaaw: [] },
    ready: true
  }
  return <FavouritesContext.Provider value={value}>{children}</FavouritesContext.Provider>
}

const table = {
  background: 'var(--panel)',
  borderRadius: 10,
  boxShadow: '0 0 0 1px var(--line)',
  padding: '4px 0'
} as const

const line = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  height: 32,
  padding: '0 12px',
  fontSize: 13,
  color: 'var(--fg)'
} as const

const num = {
  width: 44,
  textAlign: 'right',
  fontFamily: 'var(--font-mono)',
  fontSize: 12.5,
  color: 'var(--fg-2)'
} as const

const ROSTER: [string, string, string, string, string][] = [
  ['1628983', 'Shai Gilgeous-Alexander', 'G', '32.4', '6.2'],
  ['1631114', 'Jalen Williams', 'F', '21.8', '5.3'],
  ['1631096', 'Chet Holmgren', 'C', '16.9', '2.1'],
  ['1629652', 'Luguentz Dort', 'G', '10.3', '1.6'],
  ['1628392', 'Isaiah Hartenstein', 'C', '10.9', '3.7']
]

/** A team's roster: the two favourites carry the mark before their name, in the name's own cell. */
export const RosterWithFavourites = () => (
  <Starred players={['1628983', '1631096']}>
    <div style={{ ...table, width: 360 }}>
      {ROSTER.map(([id, name, position, pts, ast]) => (
        <div key={id} style={line}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <FavouriteName kind="player" id={id}>
              {name}
            </FavouriteName>
          </span>
          <span style={{ width: 16, fontSize: 11.5, color: 'var(--fg-3)' }}>{position}</span>
          <span style={num}>{pts}</span>
          <span style={num}>{ast}</span>
        </div>
      ))}
    </div>
  </Starred>
)

const STANDINGS: [string, string, string, string][] = [
  ['1610612760', 'Oklahoma City Thunder', '68-14', '.829'],
  ['1610612745', 'Houston Rockets', '52-30', '.634'],
  ['1610612747', 'Los Angeles Lakers', '50-32', '.610'],
  ['1610612743', 'Denver Nuggets', '50-32', '.610'],
  ['1610612750', 'Minnesota Timberwolves', '49-33', '.598']
]

/** Teams in a standings table: the mark is for a favourite team here. */
export const StandingsWithFavouriteTeam = () => (
  <Starred teams={['1610612743']}>
    <div style={{ ...table, width: 360 }}>
      {STANDINGS.map(([id, name, record, pct], i) => (
        <div key={id} style={line}>
          <span style={{ width: 14, fontSize: 11.5, color: 'var(--fg-3)' }}>{i + 1}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <FavouriteName kind="team" id={id}>
              {name}
            </FavouriteName>
          </span>
          <span style={num}>{record}</span>
          <span style={num}>{pct}</span>
        </div>
      ))}
    </div>
  </Starred>
)

/** In a narrow cell a long name is cut with an ellipsis; the mark comes first, so it is never lost. */
export const LongNameInANarrowCell = () => (
  <Starred players={['1628983', '203507']}>
    <div style={{ ...table, width: 190 }}>
      {(
        [
          ['1628983', 'Shai Gilgeous-Alexander', '32.4'],
          ['203507', 'Giannis Antetokounmpo', '30.1'],
          ['1629636', 'Nickeil Alexander-Walker', '9.4'],
          ['1627759', 'Jaylen Brown', '22.6']
        ] as [string, string, string][]
      ).map(([id, name, pts]) => (
        <div key={id} style={line}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <FavouriteName kind="player" id={id}>
              {name}
            </FavouriteName>
          </span>
          <span style={{ ...num, width: 34 }}>{pts}</span>
        </div>
      ))}
    </div>
  </Starred>
)

/** Outside a favourite the name reads as plain text: nothing is drawn and no room is kept. */
export const NotAFavourite = () => (
  <Starred>
    <div style={{ fontSize: 13, color: 'var(--fg)' }}>
      <FavouriteName kind="player" id="1631114">
        Jalen Williams
      </FavouriteName>
    </div>
  </Starred>
)

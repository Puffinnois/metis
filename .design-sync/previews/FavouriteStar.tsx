import { useState } from 'react'
import { FavouriteStar, FavouritesContext } from 'metis-ui'

// The star is drawn only under a favourites provider (`App.tsx` puts one above the shell). This one
// keeps the starred ids in state, so a click in the preview turns a star on and off as in the app.
function Starred({
  players = [],
  teams = [],
  children
}: {
  players?: string[]
  teams?: string[]
  children: React.ReactNode
}) {
  const [ids, setIds] = useState({ player: new Set(players), team: new Set(teams) })
  const value = {
    players: ids.player,
    teams: ids.team,
    isFavourite: (kind: 'player' | 'team', id: string) => ids[kind].has(id),
    toggle: (kind: 'player' | 'team', id: string) =>
      setIds((was) => {
        const next = new Set(was[kind])
        if (!next.delete(id)) next.add(id)
        return { ...was, [kind]: next }
      }),
    all: { nba: [], wnba: [], ncaam: [], ncaaw: [] },
    ready: true
  }
  return <FavouritesContext.Provider value={value}>{children}</FavouritesContext.Provider>
}

const head = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  fontSize: 26,
  fontWeight: 600,
  letterSpacing: '-0.01em',
  color: 'var(--fg)'
} as const

const sub = { marginTop: 6, fontSize: 12.5, color: 'var(--fg-3)' } as const

/** The large star beside a player's name, at the head of their page: off. */
export const PlayerHeadOff = () => (
  <Starred>
    <div style={head}>
      Victor Wembanyama
      <FavouriteStar kind="player" id="1641705" name="Victor Wembanyama" size="lg" />
    </div>
    <div style={sub}>San Antonio Spurs · C · 2025-26</div>
  </Starred>
)

/** The same star once given: filled gold. */
export const PlayerHeadOn = () => (
  <Starred players={['1641705']}>
    <div style={head}>
      Victor Wembanyama
      <FavouriteStar kind="player" id="1641705" name="Victor Wembanyama" size="lg" />
    </div>
    <div style={sub}>San Antonio Spurs · C · 2025-26</div>
  </Starred>
)

/** A team's page carries the same star for the team. */
export const TeamHeadOn = () => (
  <Starred teams={['1610612760']}>
    <div style={head}>
      Oklahoma City Thunder
      <FavouriteStar kind="team" id="1610612760" name="Oklahoma City Thunder" size="lg" />
    </div>
    <div style={sub}>Western Conference · 2025-26</div>
  </Starred>
)

const ROWS: [string, string, string, string][] = [
  ['1628983', 'Shai Gilgeous-Alexander', 'OKC', '32.4'],
  ['203999', 'Nikola Jokić', 'DEN', '29.1'],
  ['1629029', 'Luka Dončić', 'LAL', '28.7'],
  ['1630162', 'Anthony Edwards', 'MIN', '27.3']
]

const row = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  height: 36,
  padding: '0 10px',
  borderBottom: '1px solid var(--line-2)',
  fontSize: 13,
  color: 'var(--fg)'
} as const

/** The small star on a list's rows: the two starred are gold, the others outlined. */
export const SmallOnRows = () => (
  <Starred players={['203999', '1630162']}>
    <div style={{ width: 320, background: 'var(--panel)', borderRadius: 10, boxShadow: '0 0 0 1px var(--line)' }}>
      {ROWS.map(([id, name, team, pts]) => (
        <div key={id} style={row}>
          <FavouriteStar kind="player" id={id} name={name} />
          <span style={{ flex: 1 }}>{name}</span>
          <span style={{ fontSize: 11.5, color: 'var(--fg-3)' }}>{team}</span>
          <span style={{ width: 36, textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{pts}</span>
        </div>
      ))}
    </div>
  </Starred>
)

/**
 * With `reveal`, a star that is off stays hidden until its row (a `group/fav`) is hovered or holds
 * the focus, and keeps its room; a star that is on always shows.
 */
export const RevealOnRows = () => (
  <Starred players={['203999']}>
    <div style={{ width: 320, background: 'var(--panel)', borderRadius: 10, boxShadow: '0 0 0 1px var(--line)' }}>
      {ROWS.map(([id, name, team, pts]) => (
        <div key={id} className="group/fav" style={row}>
          <span style={{ flex: 1 }}>{name}</span>
          <span style={{ fontSize: 11.5, color: 'var(--fg-3)' }}>{team}</span>
          <span style={{ width: 36, textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{pts}</span>
          <FavouriteStar kind="player" id={id} name={name} reveal />
        </div>
      ))}
    </div>
  </Starred>
)

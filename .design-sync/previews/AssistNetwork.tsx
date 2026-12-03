import { AssistNetwork, FavouritesContext } from 'metis-ui'

// The tables read who assisted whom through the app's bridge (`api.stats.assists`). The stand-in
// bridge holds no data, so this file answers that one call, by the id the request names; an id it
// does not know is left unanswered and the component stays in its wait.

const THUNDER = '1610612760'
const NUGGETS = '1610612743'
const JOKIC = '203999'
const WAITING = '1630162'

const NAMES: Record<string, string> = {
  '1628983': 'Shai Gilgeous-Alexander',
  '1631114': 'Jalen Williams',
  '1631096': 'Chet Holmgren',
  '1628392': 'Isaiah Hartenstein',
  '1629652': 'Luguentz Dort',
  '1627936': 'Alex Caruso',
  '1630598': 'Aaron Wiggins',
  '1630198': 'Isaiah Joe',
  '1641717': 'Cason Wallace',
  '203999': 'Nikola Jokić',
  '1627750': 'Jamal Murray',
  '203932': 'Aaron Gordon',
  '1631128': 'Christian Braun',
  '1629008': 'Michael Porter Jr.',
  '1631212': 'Peyton Watson',
  '201566': 'Russell Westbrook',
  '1641816': 'Julian Strawther'
}

// passer, scorer, makes, threes: the points follow, two a make and one more a three.
type Line = [string, string, number, number]
const pairs = (lines: Line[]) =>
  lines.map(([passer, scorer, makes, threes]) => ({
    passer,
    passerName: NAMES[passer],
    scorer,
    scorerName: NAMES[scorer],
    makes,
    threes,
    points: 2 * makes + threes
  }))
const network = (lines: Line[]) => {
  const list = pairs(lines)
  return { pairs: list, total: list.reduce((n, p) => n + p.makes, 0), reason: null }
}

// A team's season: more pairs than the table lists before "Show all".
const TEAM = network([
  ['1628983', '1631114', 96, 31],
  ['1628983', '1631096', 88, 27],
  ['1631114', '1628983', 74, 18],
  ['1628983', '1628392', 71, 0],
  ['1631114', '1631096', 63, 19],
  ['1628392', '1628983', 58, 9],
  ['1628983', '1629652', 54, 41],
  ['1628983', '1630198', 49, 38],
  ['1641717', '1628983', 44, 12],
  ['1631114', '1628392', 42, 0],
  ['1627936', '1631096', 39, 11],
  ['1628392', '1631114', 37, 8],
  ['1628983', '1630598', 36, 17],
  ['1631114', '1629652', 33, 26],
  ['1641717', '1631114', 31, 9],
  ['1631096', '1628983', 29, 7],
  ['1627936', '1628983', 27, 8],
  ['1628392', '1631096', 26, 6],
  ['1630598', '1631096', 22, 5],
  ['1631114', '1630198', 21, 17],
  ['1641717', '1631096', 19, 6],
  ['1629652', '1628983', 17, 4]
])

// A player's: the pairs where they passed, and those where they scored.
const PLAYER = network([
  ['203999', '203932', 142, 21],
  ['203999', '1627750', 131, 58],
  ['203999', '1631128', 118, 24],
  ['203999', '1629008', 97, 49],
  ['203999', '1631212', 52, 11],
  ['203999', '1641816', 38, 22],
  ['203999', '201566', 34, 6],
  ['1627750', '203999', 121, 26],
  ['201566', '203999', 64, 9],
  ['1631128', '203999', 47, 8],
  ['203932', '203999', 41, 7],
  ['1629008', '203999', 22, 5]
])

const ANSWERS: Record<string, unknown> = {
  [THUNDER]: TEAM,
  [JOKIC]: PLAYER,
  [NUGGETS]: { pairs: [], total: 0, reason: 'Assists are read from the play by play, from 1996-97.' }
}

const never = new Promise<never>(() => {})
const bridge = (window as any).api
bridge.stats.assists = (_league: string, request: { id: string }) =>
  ANSWERS[request.id] ? Promise.resolve(ANSWERS[request.id]) : never

const season = (year: number) =>
  ({ season: year, seasonType: 'regular', range: { kind: 'season' } }) as never
const VERSION = '2026-06-18T09:12:44.000Z'

// Two starred players, as the shell's provider gives them: gold names in a team's pairs, a gold
// edge on a player's rows.
const starred = new Set(['1631096', '1627750'])
const favourites = {
  players: starred,
  teams: new Set<string>(),
  isFavourite: (kind: string, id: string) => kind === 'player' && starred.has(id),
  toggle: () => {},
  all: {},
  ready: true
} as never

const open = () => {}
// The tables pull themselves 8 px left for the favourite's edge.
const page = { width: 760, paddingLeft: 8, display: 'flex', flexDirection: 'column', gap: 28 } as const

// A team's Playmaking tab: its passers and scorers, the first fifteen pairs of twenty-two.
export const TeamPairs = () => (
  <FavouritesContext.Provider value={favourites}>
    <div style={page}>
      <AssistNetwork
        entity="team"
        id={THUNDER}
        scope={season(2026)}
        version={VERSION}
        onOpenPlayer={open}
      />
    </div>
  </FavouritesContext.Provider>
)

// A player's: who they feed and who feeds them, one table each.
export const PlayerFeedsAndFedBy = () => (
  <FavouritesContext.Provider value={favourites}>
    <div style={page}>
      <AssistNetwork
        entity="player"
        id={JOKIC}
        scope={season(2026)}
        version={VERSION}
        onOpenPlayer={open}
      />
    </div>
  </FavouritesContext.Provider>
)

// A season before the play by play: the reason under the heading, never an empty table.
export const BeforeThePlayByPlay = () => (
  <div style={page}>
    <AssistNetwork
      entity="team"
      id={NUGGETS}
      scope={season(1995)}
      version={VERSION}
      onOpenPlayer={open}
    />
  </div>
)

// Until the read answers.
export const Waiting = () => (
  <div style={page}>
    <AssistNetwork
      entity="player"
      id={WAITING}
      scope={season(2026)}
      version={VERSION}
      onOpenPlayer={open}
    />
  </div>
)

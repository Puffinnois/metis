import { StatsNav } from 'metis-ui'

// The nav's league menu reads every league's download state when it mounts (`useLeagueDownloads`):
// one `api.leagues.downloads()`, then `api.stats.status(league)` for each league with data.
const bridge = (window as any).api

const GB = 1024 ** 3

bridge.leagues.downloads = async () => ({
  decided: true,
  leagues: [
    { league: 'nba', on: true, hasFile: true, fileBytes: 5.1 * GB, hasData: true, roomNeeded: 0 },
    { league: 'wnba', on: true, hasFile: true, fileBytes: 0.7 * GB, hasData: true, roomNeeded: 0 },
    { league: 'ncaam', on: false, hasFile: false, fileBytes: 0, hasData: false, roomNeeded: 6 * GB },
    { league: 'ncaaw', on: false, hasFile: false, fileBytes: 0, hasData: false, roomNeeded: 6 * GB }
  ],
  freeBytes: 212.4 * GB
})

// Dated from the clock, so the status line reads "updated 2 hours ago" whenever the card is opened:
// loaded through yesterday's games, in the season that day falls in (October starts the next one).
const HOUR = 3_600_000
const yesterday = new Date(Date.now() - 24 * HOUR)
const loaded = {
  available: true,
  through: {
    season: yesterday.getUTCFullYear() + (yesterday.getUTCMonth() >= 9 ? 1 : 0),
    date: yesterday.toISOString().slice(0, 10)
  },
  updatedAt: new Date(Date.now() - 2 * HOUR).toISOString(),
  builtAt: new Date(Date.now() - 2 * HOUR).toISOString(),
  busy: false,
  progress: null,
  paused: false,
  noRoom: null
}

bridge.stats.status = async () => loaded

const keep = (): void => {}

// The app's window is at least this wide; the nav is its full width.
const frame = { width: 1440, background: 'var(--bg)', color: 'var(--fg)' } as const

const idle = { status: 'idle' } as const

/** The nav as the app opens: Leaderboards on, the data's freshness at the right. */
export const Leaderboards = () => (
  <div style={frame}>
    <StatsNav
      current="home"
      onNavigate={keep}
      status={loaded}
      update={idle}
      version="1.4.0"
      onOpenUpdate={keep}
      onToggleTheme={keep}
    />
  </div>
)

/** On a player's page, reached from a leaderboard: Players is on and Back is offered. */
export const PlayerPageWithBack = () => (
  <div style={frame}>
    <StatsNav
      current="player"
      onNavigate={keep}
      status={loaded}
      update={idle}
      version="1.4.0"
      canGoBack
      onBack={keep}
      onOpenUpdate={keep}
      onToggleTheme={keep}
    />
  </div>
)

/** A first load under way: the status line counts the files, with the pulsing dot. */
export const FirstLoad = () => (
  <div style={frame}>
    <StatsNav
      current="home"
      onNavigate={keep}
      status={{
        ...loaded,
        through: null,
        updatedAt: null,
        builtAt: null,
        busy: true,
        progress: { done: 212, total: 1486 }
      }}
      update={idle}
      version="1.4.0"
      onOpenUpdate={keep}
      onToggleTheme={keep}
    />
  </div>
)

/** A new version is known: the update pill sits before the theme switch. */
export const UpdateAvailable = () => (
  <div style={frame}>
    <StatsNav
      current="games"
      onNavigate={keep}
      status={loaded}
      update={{ status: 'available', version: '1.5.0', notes: null }}
      version="1.4.0"
      canGoBack
      onBack={keep}
      onOpenUpdate={keep}
      onToggleTheme={keep}
    />
  </div>
)

/** The first load was refused for lack of room: the status line turns red, on the Data panel. */
export const NotEnoughDiskSpace = () => (
  <div style={frame}>
    <StatsNav
      current="data"
      onNavigate={keep}
      status={{
        ...loaded,
        through: null,
        updatedAt: null,
        builtAt: null,
        noRoom: { neededBytes: 6 * GB, freeBytes: 4.2 * GB }
      }}
      update={idle}
      version="1.4.0"
      onOpenUpdate={keep}
      onToggleTheme={keep}
    />
  </div>
)

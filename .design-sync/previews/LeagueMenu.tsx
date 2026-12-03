import { useEffect, useRef } from 'react'
import { LeagueMenu, Mark, VersionTag } from 'metis-ui'

// The menu reads every league's download state when it mounts (`useLeagueDownloads`): one
// `api.leagues.downloads()`, then `api.stats.status(league)` for each league with something to read.
const bridge = (window as any).api

const GB = 1024 ** 3

const download = (league: string, on: boolean, fileBytes: number) => ({
  league,
  on,
  hasFile: fileBytes > 0,
  fileBytes,
  hasData: on || fileBytes > 0,
  roomNeeded: fileBytes > 0 ? 0 : league === 'wnba' ? 1 * GB : 6 * GB
})

// The NBA and NCAA Women are loaded; the WNBA is on with its tables still to build; NCAA Men is off.
bridge.leagues.downloads = async () => ({
  decided: true,
  leagues: [
    download('nba', true, 5.1 * GB),
    download('wnba', true, 0.2 * GB),
    download('ncaam', false, 0),
    download('ncaaw', true, 3.9 * GB)
  ],
  freeBytes: 212.4 * GB
})

bridge.stats.status = async (league: string) => ({
  available: true,
  through: league === 'wnba' ? null : { season: 2026, date: '2026-01-14' },
  updatedAt: '2026-01-15T09:12:00Z',
  builtAt: league === 'wnba' ? null : '2026-01-15T09:14:00Z',
  busy: league === 'wnba',
  progress: league === 'wnba' ? { done: 41, total: 118 } : null,
  paused: false,
  noRoom: null
})

/** The closed control: the league on screen by name. */
export const Closed = () => <LeagueMenu />

/** Where the nav puts it: after the mark, the app's name and the version. */
export const BesideTheMark = () => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 9, color: 'var(--fg)' }}>
    <Mark />
    <span style={{ fontSize: 15, lineHeight: 1, fontWeight: 600, letterSpacing: '-0.01em' }}>
      Metis
    </span>
    <VersionTag version="1.4.0" />
    <LeagueMenu />
  </div>
)

/**
 * The open menu: every league, the one on screen ticked, and a note on a league that is off or has
 * no tables yet. The menu has no `open` prop, so the story presses its button once it has mounted.
 */
export const Open = () => {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const button = box.current?.querySelector('button')
    if (!button || button.getAttribute('data-state') === 'open') return
    button.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 })
    )
  }, [])
  return (
    <div ref={box} style={{ minHeight: 230 }}>
      <LeagueMenu />
    </div>
  )
}

import { describe, expect, it } from 'vitest'
import {
  placeHolds,
  readPlace,
  sessionFromPlace,
  storeAtLaunch,
  type KeptPlace
} from '@/lib/places'
import { freshSession } from '@/lib/stats/session'
import type { StatsSeason } from '@shared/stats/types'

const scope = {
  season: 2026,
  seasonType: 'regular',
  range: { kind: 'dates', from: '2026-01-01', to: '2026-02-01' }
} as const
const board = {
  entity: 'player',
  tab: 'ALL',
  columns: ['pts', 'reb'],
  mode: 'perGame',
  sort: { by: 'pts', dir: 'desc' }
}
const kept: KeptPlace = {
  screen: 'player',
  scope: scope as KeptPlace['scope'],
  player: '4433134',
  team: '2',
  game: null,
  playerTab: 'log',
  teamTab: 'overview',
  exploreTab: 'compare',
  board: board as unknown as KeptPlace['board'],
  view: '7@t0'
}
const types = [{ type: 'regular', games: 1230 }]
const seasons = [
  { season: 2025, types, teams: [{ id: '2', code: 'BOS', name: 'Boston Celtics' }] },
  { season: 2026, types, teams: [{ id: '2', code: 'BOS', name: 'Boston Celtics' }] }
] as unknown as StatsSeason[]

describe('a place as metis.db gives it back (D59, T1914)', () => {
  it('reads a place this build wrote', () => {
    expect(readPlace(JSON.parse(JSON.stringify(kept)))).toEqual(kept)
  })

  it('reads no place from what is not one, or from a screen it does not know', () => {
    for (const raw of [null, undefined, 3, 'player', [], {}, { screen: 'fantasy' }]) {
      expect(readPlace(raw)).toBeNull()
    }
  })

  it('takes a part it cannot read alone as its default', () => {
    const read = readPlace({
      screen: 'players',
      scope: { season: '2026' },
      board: { entity: 'game' },
      player: 7,
      playerTab: '',
      exploreTab: 'map'
    })
    expect(read).toEqual({
      screen: 'players',
      scope: null,
      player: null,
      team: null,
      game: null,
      playerTab: 'overview',
      teamTab: 'overview',
      exploreTab: 'chart',
      board: null,
      view: null
    })
    expect(
      readPlace({ screen: 'home', scope: { ...scope, range: { kind: 'dates' } } })?.scope
    ).toBeNull()
    expect(
      readPlace({ screen: 'home', scope: { ...scope, range: { kind: 'last', n: 'ten' } } })?.scope
    ).toBeNull()
  })

  it('takes a season type, dates or a tab the screens do not know as that part’s default', () => {
    const at = (patch: Record<string, unknown>): ReturnType<typeof readPlace> =>
      readPlace({ ...JSON.parse(JSON.stringify(kept)), ...patch })
    expect(at({ scope: { ...scope, seasonType: 'friendly' } })?.scope).toBeNull()
    expect(at({ scope: { ...scope, seasonType: 'preseason' } })?.scope).toBeNull()
    expect(at({ scope: { ...scope, seasonType: 'counted' } })?.scope?.seasonType).toBe('counted')
    const range = (from: string, to: string): Record<string, unknown> => ({
      scope: { ...scope, range: { kind: 'dates', from, to } }
    })
    expect(at(range('2026-1-1', '2026-02-01'))?.scope).toBeNull()
    expect(at(range('2026-03-01', '2026-02-01'))?.scope).toBeNull()
    expect(at(range('2026-01-01', '2026-01-01'))?.scope).not.toBeNull()
    expect(at({ teamTab: 'foo' })?.teamTab).toBe('overview')
    expect(at({ teamTab: 'schedule' })?.teamTab).toBe('schedule')
    expect(at({ playerTab: 'cat:nothing-like-it' })?.playerTab).toBe('overview')
    expect(at({ playerTab: 'cat:scoring' })?.playerTab).toBe('cat:scoring')
  })

  it('reads the saved view a board stood for (T1915), and none from a place kept before it', () => {
    const at = (patch: Record<string, unknown>): ReturnType<typeof readPlace> =>
      readPlace({ ...JSON.parse(JSON.stringify(kept)), ...patch })
    expect(at({})?.view).toBe('7@t0')
    expect(at({ view: undefined })?.view).toBeNull()
    // A bare id names no view: SQLite gives a deleted view's id again.
    expect(at({ view: 7 })?.view).toBeNull()
    expect(at({ view: 'x'.repeat(200) })?.view).toBeNull()
  })
})

describe('the sessions at launch', () => {
  it('starts each league with a place there, each on its own screen', () => {
    const store = storeAtLaunch({ nba: kept, wnba: { ...kept, screen: 'standings' } }, 'nba')
    expect(store.screen).toBe('player')
    expect(Object.fromEntries(store.keptScreen)).toEqual({ nba: 'player', wnba: 'standings' })
    expect([...store.restored].sort()).toEqual(['nba', 'wnba'])
    expect(store.sessions.get('nba')).toEqual(sessionFromPlace(kept))
    expect(store.sessions.get('nba')).toMatchObject({
      chosen: scope,
      player: '4433134',
      playerTab: 'log',
      exploreTab: 'compare',
      open: { board, selected: null, nonce: 1, view: '7@t0' }
    })
  })

  it('starts a league never opened, and a first run, as they always have', () => {
    const first = storeAtLaunch({}, 'nba')
    expect(first.screen).toBe('home')
    expect(first.sessions.size).toBe(0)
    expect(first.restored.size).toBe(0)
    const other = storeAtLaunch({ wnba: kept, ncaam: 'garbage' }, 'nba')
    expect(other.screen).toBe('home')
    expect(other.sessions.has('nba')).toBe(false)
    expect(other.sessions.has('ncaam')).toBe(false)
    expect(other.sessions.get('wnba')?.player).toBe('4433134')
  })

  it('starts a place with no board on the default board', () => {
    expect(sessionFromPlace({ ...kept, board: null }).open).toBeNull()
    expect(sessionFromPlace({ ...kept, board: null }).games).toEqual(freshSession().games)
  })
})

describe('whether a restored place can still be shown', () => {
  it('holds a season still held, its team and its player', () => {
    expect(placeHolds(kept, seasons, false)).toBe(true)
    expect(placeHolds({ screen: 'home', scope: null, team: null }, seasons, false)).toBe(true)
  })

  it('goes home for a season no longer held', () => {
    expect(placeHolds({ ...kept, scope: { ...kept.scope!, season: 2019 } }, seasons, false)).toBe(
      false
    )
  })

  it('goes home for a season type the season no longer has', () => {
    expect(
      placeHolds({ ...kept, scope: { ...kept.scope!, seasonType: 'playoffs' } }, seasons, false)
    ).toBe(false)
  })

  it('goes home for a player no longer in the data, on the player page only', () => {
    expect(placeHolds(kept, seasons, true)).toBe(false)
    expect(placeHolds({ ...kept, screen: 'home' }, seasons, true)).toBe(true)
  })

  it('goes home for a team not in its season, or in the latest with no season chosen', () => {
    expect(placeHolds({ screen: 'team', scope: kept.scope, team: '99' }, seasons, false)).toBe(
      false
    )
    expect(placeHolds({ screen: 'team', scope: null, team: '2' }, seasons, false)).toBe(true)
    expect(placeHolds({ screen: 'team', scope: null, team: '99' }, seasons, false)).toBe(false)
  })
})

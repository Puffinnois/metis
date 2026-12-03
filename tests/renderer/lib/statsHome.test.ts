// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { homeWord, leaderLine, teamsByCode } from '@/lib/stats/home'
import { applyLeague, setLeague } from '@/lib/stats/league'
import { statusTone } from '@/lib/stats/scope'
import { LEAGUES } from '@shared/leagues'
import type { StatsSeason, StatsStatus } from '@shared/stats/types'

afterEach(() => setLeague('nba'))

const season = (teams: StatsSeason['teams']): StatsSeason => ({
  season: 2026,
  firstDate: '2025-10-21',
  lastDate: '2026-04-12',
  types: [],
  teams
})

describe('the home band', () => {
  it('names the pros by initials and the colleges in full', () => {
    expect(homeWord(LEAGUES.nba)).toBe('NBA')
    expect(homeWord(LEAGUES.wnba)).toBe('WNBA')
    expect(homeWord(LEAGUES.ncaam)).toBe("NCAA Men's Basketball")
    expect(homeWord(LEAGUES.ncaaw)).toBe("NCAA Women's Basketball")
  })
})

describe('the leader cards', () => {
  const teams = teamsByCode(
    season([
      { id: '13', code: 'LAL', name: 'Los Angeles Lakers', conference: null, division: null },
      { id: '99', code: 'LAL', name: 'Old Lakers', conference: null, division: null },
      { id: '25', code: 'OKC', name: 'Oklahoma City Thunder', conference: null, division: null }
    ])
  )

  it('finds a row’s team by its code, the first of a code used twice', () => {
    expect(teams.get('LAL')?.id).toBe('13')
    expect(teams.get('OKC')?.id).toBe('25')
    expect(teams.get('BOS')).toBeUndefined()
    expect(teamsByCode(undefined).size).toBe(0)
  })

  it('writes the leader’s team line from what it knows', () => {
    expect(leaderLine('OKC', teams.get('OKC'))).toBe('OKC · Oklahoma City Thunder')
    expect(leaderLine('BOS', undefined)).toBe('BOS')
    expect(leaderLine(null, undefined)).toBe('')
  })
})

describe('the league on the root', () => {
  it('names the league on screen, for the league styles', () => {
    applyLeague('nba')
    expect(document.documentElement.dataset.league).toBe('nba')
    setLeague('ncaaw')
    expect(document.documentElement.dataset.league).toBe('ncaaw')
    setLeague('wnba')
    expect(document.documentElement.dataset.league).toBe('wnba')
  })
})

describe('the status dot', () => {
  const loaded: StatsStatus = {
    available: true,
    through: { season: 2026, date: '2026-04-12' },
    updatedAt: '2026-04-13T08:00:00Z',
    builtAt: '2026-04-13T08:00:00Z',
    busy: false,
    progress: null,
    paused: false,
    noRoom: null
  }
  const none: StatsStatus = { ...loaded, through: null, updatedAt: null, builtAt: null }
  const room = { neededBytes: 9e9, freeBytes: 1e9 }

  it('is green only when the tables are loaded and nothing is wrong', () => {
    expect(statusTone(loaded)).toBe('good')
    expect(statusTone({ ...loaded, paused: true })).toBe('good')
  })

  it('pulses while a load runs', () => {
    expect(statusTone({ ...loaded, busy: true })).toBe('busy')
    expect(statusTone({ ...none, busy: true })).toBe('busy')
    expect(statusTone({ ...none, noData: 'derived', busy: true })).toBe('busy')
  })

  it('warns for every state that keeps the stats off the screens', () => {
    // "No WNBA stats yet": the league is off, with no worker.
    expect(statusTone({ ...none, available: false, noData: 'off' })).toBe('warn')
    // "Not enough disk space", with or without tables.
    expect(statusTone({ ...none, noData: 'derived', noRoom: room })).toBe('warn')
    expect(statusTone({ ...loaded, noRoom: room })).toBe('warn')
    // "Loading paused" before the first tables.
    expect(statusTone({ ...none, noData: 'derived', paused: true, busy: true })).toBe('warn')
    expect(statusTone({ ...none, paused: true })).toBe('warn')
    // Files loaded with no tables, nothing loaded, and the worker down.
    expect(statusTone({ ...none, noData: 'derived' })).toBe('warn')
    expect(statusTone(none)).toBe('warn')
    expect(statusTone({ ...loaded, available: false })).toBe('warn')
  })

  it('draws no dot before the status arrives', () => {
    expect(statusTone(null)).toBeNull()
  })
})

// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { homeWord, leaderLine, teamsByCode } from '@/lib/stats/home'
import { applyLeague, setLeague } from '@/lib/stats/league'
import { LEAGUES } from '@shared/leagues'
import type { StatsSeason } from '@shared/stats/types'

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

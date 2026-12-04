import { describe, expect, it } from 'vitest'
import {
  barTone,
  belowSample,
  pairOf,
  recordLine,
  seasonTeam,
  themeOf
} from '@/lib/stats/pageTheme'
import { GLANCE, glanceLines } from '@/lib/stats/player'
import type { StatsSeason } from '@shared/stats/types'

const season = (n: number, teams: object[]): StatsSeason => ({ season: n, teams }) as StatsSeason

// The franchise that moved: one id, Seattle's colours in 2008, Oklahoma City's from 2009.
const SEASONS = [
  season(2009, [
    {
      id: '1610612760',
      code: 'OKC',
      name: 'Oklahoma City Thunder',
      primary: '007ac1',
      alternate: 'ef3b24'
    },
    {
      id: '1610612743',
      code: 'DEN',
      name: 'Denver Nuggets',
      primary: '0e2240',
      alternate: 'fec524'
    }
  ]),
  season(2008, [
    {
      id: '1610612760',
      code: 'SEA',
      name: 'Seattle SuperSonics',
      primary: '00653a',
      alternate: 'ffc200'
    },
    { id: '1610612743', code: 'DEN', name: 'Denver Nuggets' }
  ])
] as StatsSeason[]

describe('the team and player pages’ colours (T1906)', () => {
  it('learns the theme from the appearance as applied, in one place', () => {
    expect(themeOf({ theme: 'dark' } as never)).toBe('dark')
    expect(themeOf({ theme: 'grey' } as never)).toBe('grey')
    expect(themeOf({ theme: 'light' } as never)).toBe('light')
  })

  it('wears each season’s colours: Seattle’s before the move, Oklahoma City’s after', () => {
    expect(pairOf(seasonTeam(SEASONS, 2008, { id: '1610612760' }))).toEqual({
      primary: '00653a',
      alternate: 'ffc200'
    })
    expect(pairOf(seasonTeam(SEASONS, 2009, { id: '1610612760' }))).toEqual({
      primary: '007ac1',
      alternate: 'ef3b24'
    })
  })

  it('finds a player’s team by the code their row carries, the id where only that is known', () => {
    expect(seasonTeam(SEASONS, 2009, { code: 'DEN' })?.name).toBe('Denver Nuggets')
    expect(seasonTeam(SEASONS, 2009, { code: null, id: '1610612743' })?.code).toBe('DEN')
    expect(seasonTeam(SEASONS, 2008, { code: 'OKC' })).toBeNull()
    expect(seasonTeam(SEASONS, 1990, { id: '1610612743' })).toBeNull()
  })

  it('gives a team with no colour, or no team, none: the page takes its league’s', () => {
    expect(pairOf(seasonTeam(SEASONS, 2008, { code: 'DEN' }))).toEqual({
      primary: null,
      alternate: null
    })
    expect(pairOf(null)).toEqual({ primary: null, alternate: null })
  })

  it('tones a bar green from the 60th, red to the 40th, grey between and with no better end', () => {
    expect(barTone(60, false)).toBe('good')
    expect(barTone(59, false)).toBe('mid')
    expect(barTone(41, false)).toBe('mid')
    expect(barTone(40, false)).toBe('bad')
    expect(barTone(99, true)).toBe('mid')
  })

  it('keeps the 1.4 tiles’ numbers in the line under the record, the margin in its tone', () => {
    expect(
      recordLine({ pointsPerGame: '120.4', allowedPerGame: '108.1', margin: '+12.3', tone: 'good' })
    ).toEqual({
      lead: 'Per game 120.4 scored · 108.1 allowed',
      margin: '+12.3 margin',
      tone: 'good'
    })
    expect(
      recordLine({ pointsPerGame: '99.0', allowedPerGame: '99.0', margin: '0.0', tone: null })
    ).toMatchObject({ tone: 'mid' })
    expect(recordLine(null)).toBeNull()
  })

  it('says a team with no games in scope has none, not a line of dashes', () => {
    expect(
      recordLine({ pointsPerGame: '—', allowedPerGame: '—', margin: '—', tone: null })
    ).toEqual({ lead: 'No games in this scope', margin: null, tone: 'mid' })
  })

  it('draws an empty track only for a value under the sample, not a season outside coverage', () => {
    const line = { percentile: null, missing: null, value: '21.4' }
    expect(belowSample(line)).toBe(true)
    expect(belowSample({ ...line, percentile: 55 })).toBe(false)
    expect(belowSample({ ...line, missing: 'Tracked from 2013-14' })).toBe(false)
    expect(belowSample({ ...line, value: '—' })).toBe(false)
    expect(belowSample({ ...line, info: { unranked: true } })).toBe(false)
  })

  it('puts six lines above a player’s tabs, in their order, skipping one the league lacks', () => {
    expect(GLANCE).toHaveLength(6)
    const lines = ['per', 'ast', 'fg_pct', 'pts', 'ts_pct', 'reb'].map((metric) => ({ metric }))
    expect(glanceLines(lines).map((l) => l.metric)).toEqual(['pts', 'reb', 'ast', 'ts_pct', 'per'])
  })
})

import { describe, expect, it } from 'vitest'
import { metricIn, METRICS } from '@shared/stats/catalogue'
import { COLLEGE_STINTS_COVERAGE } from '@shared/stats/catalogue/college'
import { STINTS, STINT_SAMPLE_LABELS } from '@shared/stats/catalogue/stints'
import { SAMPLE_LABELS } from '@shared/stats/samples'
import { LEAGUES } from '@shared/leagues'

const def = (id: string): (typeof STINTS)[number] => {
  const m = METRICS.get(id)
  if (!m) throw new Error(`no ${id}`)
  return m
}

describe('a player’s stints in the catalogue (T1703.3)', () => {
  it('reads the stints table, in Playing time, in every league', () => {
    expect(STINTS.map((m) => m.id)).toEqual(['stint_n', 'stint_avg', 'stint_longest'])
    for (const m of STINTS) {
      expect(m.built, m.id).toBe('player_stints')
      expect(m.entity, m.id).toBe('player')
      expect(m.direction, m.id).toBe('neutral')
      expect(m.categories, m.id).toEqual(['playing_time.games_minutes'])
      for (const id of ['nba', 'wnba', 'ncaam', 'ncaaw'] as const) {
        expect(metricIn(m, LEAGUES[id]).unavailable, `${m.id} ${id}`).toBeUndefined()
      }
    }
    expect(def('stint_avg').unit).toBe('minutes')
    expect(def('stint_longest').unit).toBe('minutes')
    expect(def('stint_n').aggregation).toBe('sum')
  })

  it('starts with each league’s play by play, and the colleges say what theirs is worth', () => {
    expect(metricIn(def('stint_n'), LEAGUES.nba).firstSeason).toBe(1997)
    expect(metricIn(def('stint_n'), LEAGUES.ncaam).firstSeason).toBe(2022)
    for (const id of ['ncaam', 'ncaaw'] as const) {
      const notes = metricIn(def('stint_avg'), LEAGUES[id]).seasonNotes
      expect(notes?.[0].note).toBe(COLLEGE_STINTS_COVERAGE)
      expect(notes?.[0].seasons).toContain(2026)
    }
    // Not the on-court words, which name the ten on the floor.
    expect(metricIn(def('stint_avg'), LEAGUES.ncaam).description).not.toContain('ten players')
    expect(metricIn(def('stint_avg'), LEAGUES.nba).seasonNotes).toBeUndefined()
    expect(metricIn(def('stint_avg'), LEAGUES.wnba).seasonNotes).toBeUndefined()
  })

  it('names its samples, and says a stay over a break between periods is one', () => {
    for (const m of STINTS) {
      expect(SAMPLE_LABELS, m.id).toHaveProperty(m.sample)
      expect(m.description, m.id).toContain('staying on over a break between periods is one')
    }
    expect(STINT_SAMPLE_LABELS.stint_games).toBe('games with a stint')
  })
})

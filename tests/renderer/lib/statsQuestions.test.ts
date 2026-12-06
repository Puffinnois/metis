import { describe, expect, it } from 'vitest'
import { LEAGUE_IDS, LEAGUES } from '@shared/leagues'
import { CATALOGUE, METRICS, metricIn } from '@shared/stats/catalogue'
import { QUESTIONS } from '@shared/stats/catalogue/questions'
import { CATEGORIES } from '@shared/stats/categories'
import { matchQuestion, metricOf, questionsFor } from '@/lib/stats/jump'
import type { MetricInfo } from '@shared/stats/types'

/** A league's catalogue as the renderer reads it: a metric the league lacks reads unavailable. */
const byIdOf = (id: (typeof LEAGUE_IDS)[number]): Map<string, MetricInfo> =>
  new Map(CATALOGUE.map((d) => [d.id, metricIn(d, LEAGUES[id]) as unknown as MetricInfo] as const))

describe('the written list of questions (T1910, D59)', () => {
  it('names each question once, and only metrics the catalogue has, of the question’s kind', () => {
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length)
    for (const q of QUESTIONS) {
      expect(q.metrics.length).toBeGreaterThan(0)
      for (const id of q.metrics) {
        expect(METRICS.get(id), `${q.id}: ${id}`).toBeDefined()
        expect(METRICS.get(id)?.entity, `${q.id}: ${id}`).toBe(q.entity)
      }
      expect(
        CATEGORIES.some((c) => c.id === q.category),
        q.category
      ).toBe(true)
    }
  })

  it('files each question under a category its first metric is placed in', () => {
    for (const q of QUESTIONS) {
      const placed = (METRICS.get(q.metrics[0])?.categories ?? []).map((p) => p.split('.')[0])
      expect(placed, q.id).toContain(q.category)
    }
  })

  it.each(LEAGUE_IDS)('answers at least one question in every category the %s has', (league) => {
    const byId = byIdOf(league)
    const held = new Set(
      [...byId.values()]
        .filter((m) => m.tier !== 'stored' && !m.unavailable)
        .flatMap((m) => (m.categories ?? []).map((p) => p.split('.')[0]))
    )
    const asked = questionsFor(byId)
    for (const c of CATEGORIES) {
      if (!held.has(c.id)) continue
      expect(
        asked.some((q) => q.category === c.id),
        `${league}: no question for ${c.id}`
      ).toBe(true)
    }
  })

  it('reads the next metric a league has where it lacks the first: fouls drawn', () => {
    const q = QUESTIONS.find((x) => x.id === 'fouls-drawn')!
    expect(metricOf(q, byIdOf('nba'))?.id).toBe('nba_pfd')
    expect(metricOf(q, byIdOf('ncaam'))?.id).toBe('pbp_fd')
  })

  it('offers no question of a category the league lacks: play types outside the NBA', () => {
    expect(questionsFor(byIdOf('nba')).some((q) => q.category === 'play_types')).toBe(true)
    expect(questionsFor(byIdOf('wnba')).some((q) => q.category === 'play_types')).toBe(false)
    expect(questionsFor(byIdOf('ncaaw')).some((q) => q.category === 'predictive')).toBe(false)
  })

  it('finds every question by its own words', () => {
    for (const q of QUESTIONS) expect(matchQuestion(q.ask)?.id, q.ask).toBe(q.id)
  })
})

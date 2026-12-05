import { describe, expect, it } from 'vitest'
import {
  ASK_ROWS,
  askFirst,
  askOnHome,
  findMetrics,
  findPlayers,
  findScreens,
  findTeams,
  jumpFind,
  jumpRows,
  looksLikeQuestion,
  matchQuestion,
  metricOf,
  questionsFor,
  stem,
  wordsOf
} from '@/lib/stats/jump'
import { BOARDS } from '@/lib/stats/boards'
import { playerIndex } from '@/lib/stats/playerSearch'
import { QUESTIONS } from '@shared/stats/catalogue/questions'
import { LEAGUES } from '@shared/leagues'
import { CATALOGUE, metricIn } from '@shared/stats/catalogue'
import type { MetricInfo, StatsIndexedPlayer, StatsTeam } from '@shared/stats/types'

const NBA = CATALOGUE.map((d) => metricIn(d, LEAGUES.nba) as unknown as MetricInfo)
const WNBA = CATALOGUE.map((d) => metricIn(d, LEAGUES.wnba) as unknown as MetricInfo)
const byId = (c: MetricInfo[]): Map<string, MetricInfo> => new Map(c.map((m) => [m.id, m]))

/** An index past the first 1,000: the names a board never holds are still found. */
const INDEX: StatsIndexedPlayer[] = [
  { id: '1', name: 'Luka Dončić', lastSeason: 2026, team: 'LAL' },
  { id: '2', name: 'Lukas Kennard', lastSeason: 2026, team: 'MEM' },
  { id: '3', name: 'Nikola Jokić', lastSeason: 2026, team: 'DEN' },
  ...Array.from({ length: 1200 }, (_, i) => ({
    id: `x${i}`,
    name: `Filler Player ${i}`,
    lastSeason: 2026,
    team: 'BOS'
  })),
  { id: '1203', name: 'Malachi Luka', lastSeason: 2019, team: 'SAC' }
]

const TEAMS = [
  { id: '1610612743', code: 'DEN', name: 'Denver Nuggets', conference: 'west' },
  { id: '1610612738', code: 'BOS', name: 'Boston Celtics', conference: 'east' },
  { id: '1610612747', code: 'LAL', name: 'Los Angeles Lakers', conference: 'west' }
] as unknown as StatsTeam[]

describe('the words a question is read by', () => {
  it('folds case, accents, punctuation and plurals', () => {
    expect(wordsOf('Who BLOCKS shots?')).toEqual(['who', 'block', 'shot'])
    expect(stem('passes')).toBe('pass')
    expect(stem('rebounding')).toBe('rebound')
    expect(stem('miss')).toBe('miss')
  })

  it('knows a question by its shape', () => {
    expect(looksLikeQuestion('who blocks shots')).toBe(true)
    expect(looksLikeQuestion('best passer')).toBe(true)
    expect(looksLikeQuestion('anything?')).toBe(true)
    expect(looksLikeQuestion('jokic')).toBe(false)
  })
})

describe('a question answered from the written list', () => {
  it.each([
    ['who blocks shots', 'blocks'],
    ['Who blocks the most shots?', 'blocks'],
    ['best shot blocker', 'blocks'],
    ['rim protector', 'blocks'],
    ['best three point shooter', 'three'],
    ['who is the most efficient scorer', 'efficient'],
    ['top scorer', 'scorer'],
    ['points', 'scorer'],
    ['who gets to the line', 'fouls-drawn'],
    ['who has the best record', 'wins'],
    ['title odds', 'title'],
    ['who dishes dimes', 'passer'],
    ['who crashes the glass', 'rebounds']
  ])('“%s” is %s', (text, id) => {
    expect(matchQuestion(text)?.id).toBe(id)
  })

  it('answers no name and no question it does not hold', () => {
    expect(matchQuestion('jokic')).toBeNull()
    expect(matchQuestion('lu')).toBeNull()
    expect(matchQuestion('who is the tallest')).toBeNull()
    expect(matchQuestion('')).toBeNull()
  })

  it('says a question with no match is one, so the box can offer the search', () => {
    const found = jumpFind('who is the tallest?', {
      index: null,
      teams: [],
      catalogue: NBA,
      byId: byId(NBA),
      league: LEAGUES.nba
    })
    expect(found.question).toBeNull()
    expect(found.noMatch).toBe(true)
  })

  it('hears a question the league cannot answer, rather than the nearest one it can', () => {
    const at = (c: MetricInfo[]): string | undefined =>
      jumpFind('isolation scorer', {
        index: null,
        teams: [],
        catalogue: c,
        byId: byId(c),
        league: LEAGUES.nba
      }).question?.id
    expect(at(NBA)).toBe('isolation')
    expect(at(WNBA)).toBe('isolation')
  })
})

describe('the questions offered before anything is asked', () => {
  it('are the same six in the empty box and on the home: the first the league can be asked', () => {
    for (const c of [NBA, WNBA]) {
      const asked = askFirst(byId(c))
      expect(asked).toHaveLength(ASK_ROWS)
      expect(asked).toEqual(questionsFor(byId(c)).slice(0, ASK_ROWS))
    }
  })
})

describe('the home’s question chips', () => {
  const boards = BOARDS.map((b) => b.metric)
  it.each(['nba', 'wnba', 'ncaam', 'ncaaw'] as const)(
    'in the %s ask about no statistic a home board shows, at most six',
    (league) => {
      const c = CATALOGUE.map((d) => metricIn(d, LEAGUES[league]) as unknown as MetricInfo)
      const asked = askOnHome(byId(c), boards)
      expect(asked.length).toBeGreaterThan(0)
      expect(asked.length).toBeLessThanOrEqual(ASK_ROWS)
      for (const q of asked) expect(boards).not.toContain(metricOfIn(q, c))
      // In the list's order, and every question left out is one a board answers.
      const all = questionsFor(byId(c))
      const skipped = all
        .slice(0, all.indexOf(asked[asked.length - 1]))
        .filter((q) => !asked.includes(q))
      for (const q of skipped) expect(boards).toContain(metricOfIn(q, c))
    }
  )

  it('give way when a board is added for the same statistic', () => {
    const first = askOnHome(byId(NBA), boards)[0]
    const more = askOnHome(byId(NBA), [...boards, metricOfIn(first, NBA)])
    expect(more).not.toContain(first)
  })
})

const metricOfIn = (q: (typeof QUESTIONS)[number], c: MetricInfo[]): string =>
  metricOf(q, byId(c))?.id ?? ''

describe('names, statistics and screens', () => {
  const index = playerIndex(INDEX)

  it('finds a player past the first 1,000 of a board, from the league’s index', () => {
    const { rows } = findPlayers(index, 'malachi', LEAGUES.nba)
    expect(rows.map((r) => r.id)).toEqual(['1203'])
    expect(rows[0]).toMatchObject({ detail: 'SAC · 2018-19', season: 2019 })
  })

  it('lists a name that starts with the letters first, then a word of it, then inside it', () => {
    const { rows } = findPlayers(index, 'luka', LEAGUES.nba)
    expect(rows.map((r) => r.name)).toEqual(['Luka Dončić', 'Lukas Kennard', 'Malachi Luka'])
  })

  it('needs two letters, and counts what it does not list', () => {
    expect(findPlayers(index, 'l', LEAGUES.nba).rows).toEqual([])
    const many = findPlayers(index, 'filler', LEAGUES.nba)
    expect(many.rows).toHaveLength(6)
    expect(many.more).toBe(1194)
  })

  it('finds a team by code or name', () => {
    expect(findTeams(TEAMS, 'den').rows[0]).toMatchObject({
      id: '1610612743',
      name: 'Denver Nuggets'
    })
    expect(findTeams(TEAMS, 'celtics').rows.map((t) => t.detail)).toEqual(['BOS · East'])
  })

  it('finds a statistic by its abbreviation first, then its name', () => {
    const { rows } = findMetrics(NBA, 'ts%')
    expect(rows[0]).toMatchObject({ id: 'ts_pct', name: 'True shooting percentage', missing: null })
    expect(findMetrics(NBA, 'true shooting perc').rows[0].id).toBe('ts_pct')
  })

  it('lists a statistic the league lacks after those it has, with the catalogue’s reason', () => {
    const { rows } = findMetrics(WNBA, 'isolation points per')
    expect(rows[0].missing).toBe('Not published for the WNBA: no release holds play types.')
  })

  it('finds a screen by its name or another word for it', () => {
    expect(findScreens('stand').rows.map((s) => s.id)).toEqual(['standings'])
    expect(findScreens('schedule').rows.map((s) => s.id)).toEqual(['games'])
    expect(findScreens('gloss').rows[0]).toMatchObject({ screen: 'glossary' })
    expect(findScreens('trends').rows[0]).toMatchObject({ screen: 'explore', exploreTab: 'trends' })
  })

  it('walks players, teams, statistics and screens in that order', () => {
    const found = jumpFind('den', {
      index,
      teams: TEAMS,
      catalogue: NBA,
      byId: byId(NBA),
      league: LEAGUES.nba
    })
    const kinds = jumpRows(found).map((h) => h.kind)
    expect(kinds.indexOf('team')).toBeGreaterThanOrEqual(0)
    expect([...kinds].sort((a, b) => order(a) - order(b))).toEqual(kinds)
  })
})

const order = (k: string): number => ['player', 'team', 'metric', 'screen'].indexOf(k)

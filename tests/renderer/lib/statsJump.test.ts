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

  it('takes a statistic’s word typed alone for no question: the statistic is found instead', () => {
    expect(matchQuestion('points')).toBeNull()
    expect(matchQuestion('blocks')).toBeNull()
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
    ['most points', 'scorer'],
    ['who wins the most', 'wins'],
    ['who scores the most efficiently', 'efficient'],
    ['who will win the title', 'title'],
    ['who gets to the line', 'fouls-drawn'],
    ['who has the best record', 'wins'],
    ['title odds', 'title'],
    ['who dishes dimes', 'passer'],
    ['who crashes the glass', 'rebounds']
  ])('“%s” is %s', (text, id) => {
    expect(matchQuestion(text)?.id).toBe(id)
  })

  it('hears every phrase of the list as its own question', () => {
    for (const q of QUESTIONS) {
      expect(matchQuestion(q.ask)?.id, q.ask).toBe(q.id)
      for (const w of q.words) expect(matchQuestion(w)?.id, w).toBe(q.id)
    }
  })

  it('never answers a question asking for the worst with the best, and says so', () => {
    for (const text of [
      'who has the fewest steals',
      'worst passer',
      'least efficient scorer',
      'lowest three point percentage'
    ]) {
      expect(matchQuestion(text), text).toBeNull()
      const found = jumpFind(text, {
        index: null,
        teams: [],
        catalogue: NBA,
        byId: byId(NBA),
        league: LEAGUES.nba
      })
      expect(found.noMatch, text).toBe(true)
    }
  })

  it('takes a name typed alone for a name, never losing Enter to a question', () => {
    const named = playerIndex([
      { id: 'b', name: 'LaMelo Ball', lastSeason: 2026, team: 'CHA' },
      { id: 'm', name: 'Miles Bridges', lastSeason: 2026, team: 'CHA' },
      { id: 'l', name: 'Jordan Long', lastSeason: 2024, team: 'BKN' },
      { id: 'i', name: 'Johnny Line', lastSeason: 2023, team: 'UTA' }
    ])
    for (const [text, id] of [
      ['Ball', 'b'],
      ['Miles', 'm'],
      ['Long', 'l'],
      ['Line', 'i']
    ]) {
      const found = jumpFind(text, {
        index: named,
        teams: [],
        catalogue: NBA,
        byId: byId(NBA),
        league: LEAGUES.nba
      })
      expect(found.players.rows[0]?.id, text).toBe(id)
      // Either no question at all, or the names before it.
      expect(found.question === null || found.namesFirst, text).toBe(true)
    }
    // Asked as a question, the question stands first.
    const asked = jumpFind('who has the ball the most', {
      index: named,
      teams: [],
      catalogue: NBA,
      byId: byId(NBA),
      league: LEAGUES.nba
    })
    expect(asked.question?.id).toBe('usage')
    expect(asked.namesFirst).toBe(false)
  })

  it('finds the name after “who is”, “show me” and their like when no question matches', () => {
    const at = (text: string): ReturnType<typeof jumpFind> =>
      jumpFind(text, {
        index: playerIndex(INDEX),
        teams: TEAMS,
        catalogue: NBA,
        byId: byId(NBA),
        league: LEAGUES.nba
      })
    for (const text of ['who is luka', 'who’s luka', "who's luka", 'find luka', 'where is luka']) {
      const found = at(text)
      expect(found.players.rows[0]?.name, text).toBe('Luka Dončić')
      expect(found.noMatch, text).toBe(false)
    }
    expect(at('show me denver').teams.rows[0]?.name).toBe('Denver Nuggets')
    // A question that matches keeps its words: nothing is taken off.
    expect(at('who is the best rebounder').question?.id).toBe('rebounds')
  })

  // B1 of the box's verifier: "miles" is a phrase of the running question, so these read as Distance
  // and Enter opened its board. A name never loses Enter to a question, whatever is around it.
  it('puts a name before a question that leaves its other words over, with leading words or a “?”', () => {
    const named = playerIndex([
      { id: 'm', name: 'Miles Bridges', lastSeason: 2026, team: 'CHA' },
      { id: 'mc', name: 'Miles McBride', lastSeason: 2026, team: 'NYK' }
    ])
    const at = (text: string): ReturnType<typeof jumpFind> =>
      jumpFind(text, {
        index: named,
        teams: [],
        catalogue: NBA,
        byId: byId(NBA),
        league: LEAGUES.nba
      })
    for (const [text, id] of [
      ['who is Miles Bridges', 'm'],
      ['find Miles McBride', 'mc'],
      ['show me Miles Bridges', 'm'],
      ['Miles Bridges?', 'm']
    ]) {
      const found = at(text)
      expect([text, found.players.rows[0]?.id]).toEqual([text, id])
      expect([text, found.question === null || found.namesFirst]).toEqual([text, true])
      expect([text, jumpRows(found)[0]?.id]).toEqual([text, id])
    }
    // Questions that know every word they hold stay questions, first.
    for (const [text, id] of [
      ['who is the best scorer', 'scorer'],
      ['who blocks shots', 'blocks']
    ]) {
      const found = at(text)
      expect([text, found.question?.id, found.namesFirst]).toEqual([text, id, false])
    }
  })

  // C1 of the second verifier: one-word names with leading words were not even listed ("who is Ball"
  // gave the usage answer and no player). Names are always searched on the bare text, and come first
  // unless a whole phrase of two or more of the question's words is typed.
  it('lists a one-word name after leading words first, unless a whole phrase of the question is typed', () => {
    const named = playerIndex([
      { id: 'b', name: 'LaMelo Ball', lastSeason: 2026, team: 'CHA' },
      { id: 'm', name: 'Miles Bridges', lastSeason: 2026, team: 'CHA' }
    ])
    const teams = [
      ...TEAMS,
      { id: 'duke', code: 'DUKE', name: 'Duke Blue Devils', conference: 'acc' }
    ] as unknown as StatsTeam[]
    const at = (text: string): ReturnType<typeof jumpFind> =>
      jumpFind(text, { index: named, teams, catalogue: NBA, byId: byId(NBA), league: LEAGUES.nba })
    for (const [text, id] of [
      ['who is Ball', 'b'],
      ['find Miles', 'm'],
      ['show me Miles', 'm'],
      ['who is Miles', 'm'],
      ['Ball', 'b'],
      ['show me duke', 'duke']
    ]) {
      const found = at(text)
      expect([text, jumpRows(found)[0]?.id]).toEqual([text, id])
      expect([text, found.question === null || found.namesFirst]).toEqual([text, true])
    }
    // "who is Miles" still asks the running question, after the name.
    expect(at('who is Miles').question?.id).toBe('runs')
    // A whole phrase of two or more of the question's words: the answer first.
    for (const [text, id] of [
      ['who runs the most miles', 'runs'],
      ['who blocks shots', 'blocks'],
      ['who is the best scorer', 'scorer'],
      ['find the best rebounder', 'rebounds']
    ]) {
      const found = at(text)
      expect([text, found.question?.id, found.namesFirst]).toEqual([text, id, false])
    }
    expect(at('who runs the most miles').surely).toBe(true)
    expect(at('who is Miles').surely).toBe(false)
  })

  // C9: "where is the standings" found nothing: a leading "the" comes off before the screens and the
  // names are searched.
  it('takes a leading “the” off before screens and names', () => {
    const found = jumpFind('where is the standings', {
      index: null,
      teams: TEAMS,
      catalogue: NBA,
      byId: byId(NBA),
      league: LEAGUES.nba
    })
    expect(found.screens.rows.map((r) => r.id)).toEqual(['standings'])
    expect(
      jumpFind('the nuggets', {
        index: null,
        teams: TEAMS,
        catalogue: NBA,
        byId: byId(NBA),
        league: LEAGUES.nba
      }).teams.rows[0]?.id
    ).toBe('1610612743')
  })

  // B3: words before a question, and the "s" of "who's", stopped it matching.
  it('hears a question after leading words, and “who’s” as “who is”', () => {
    expect(
      jumpFind('show me who blocks the most', {
        index: null,
        teams: [],
        catalogue: NBA,
        byId: byId(NBA),
        league: LEAGUES.nba
      }).question?.id
    ).toBe('blocks')
    expect(matchQuestion('who’s scoring the most')?.id).toBe('scorer')
    expect(matchQuestion("who's scoring the most")?.id).toBe('scorer')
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

describe('names with hyphens and apostrophes', () => {
  const marked = playerIndex([
    { id: 'k', name: 'Karl-Anthony Towns', lastSeason: 2026, team: 'NYK' },
    { id: 'd', name: "De'Aaron Fox", lastSeason: 2026, team: 'SAS' },
    { id: 'a', name: 'Aaron Gordon', lastSeason: 2026, team: 'DEN' }
  ])
  it('are found with spaces typed for the marks, ranked as the name itself', () => {
    expect(findPlayers(marked, 'karl anthony', LEAGUES.nba).rows[0]?.id).toBe('k')
    expect(findPlayers(marked, 'karlanthony', LEAGUES.nba).rows[0]?.id).toBe('k')
    expect(findPlayers(marked, 'anthony towns', LEAGUES.nba).rows[0]?.id).toBe('k')
    expect(findPlayers(marked, 'de aaron', LEAGUES.nba).rows[0]?.id).toBe('d')
    expect(findPlayers(marked, 'deaaron fox', LEAGUES.nba).rows[0]?.id).toBe('d')
    // "aaron" starts Aaron Gordon's name and a word of De'Aaron Fox's spaced: the start first.
    expect(findPlayers(marked, 'aaron', LEAGUES.nba).rows.map((r) => r.id)).toEqual(['a', 'd'])
  })

  it('builds only the rows listed, counting the rest', () => {
    const many = playerIndex(
      Array.from({ length: 20000 }, (_, i) => ({
        id: `p${i}`,
        name: `Sam Smith ${i}`,
        lastSeason: 2026,
        team: 'DUKE'
      }))
    )
    const found = findPlayers(many, 'smith', LEAGUES.ncaam)
    expect(found.rows).toHaveLength(6)
    expect(found.rows[0].id).toBe('p0')
    expect(found.more).toBe(19994)
  })
})

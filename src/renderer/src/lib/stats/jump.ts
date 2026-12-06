import { searchKey } from '@/lib/stats/leaderboard'
import { placementLabel } from '@/lib/stats/glossary'
import { matchTeams, teamChoices } from '@/lib/stats/teamSearch'
import type { StatsScreen } from '@/lib/stats/screens'
import type { PlayerIndex } from '@/lib/stats/playerSearch'
import type { ExploreTab } from '@/lib/stats/explore'
import type { League } from '@shared/leagues'
import { QUESTIONS, type Question } from '@shared/stats/catalogue/questions'
import type { MetricInfo, StatsTeam } from '@shared/stats/types'

/*
 * The jump box (T1910, D59): what a few letters find in the league on screen. A player from the
 * league's index (everyone with a page, past the first 1,000 a board holds), a team of its latest
 * season, a statistic of its catalogue, a screen, and a question in plain words from the written list
 * (`QUESTIONS`). Nothing here reads; the box hands in what the app already holds.
 */

/** Letters a search needs before names are searched: one letter would list thousands. */
export const JUMP_MIN = 2

/** Letters before a match inside a word counts ("ts" in "Points" does not, "shoot" does). */
export const INSIDE_MIN = 4

/**
 * Whether the text could be a name: letters, digits, spaces and a name's own marks. "ts%" or "3p%" is
 * an abbreviation, which finds statistics, not players named Ts….
 */
export const nameLike = (text: string): boolean => /^[\p{L}\p{N}\s.'’-]+$/u.test(text.trim())

/** Rows listed at most, per kind; the rest are counted. */
export const JUMP_ROWS = { player: 6, team: 4, metric: 6, screen: 4 } as const

// ---- Questions ----

/** Words that carry no subject of their own: "who", "the", "most". */
const STOP = new Set([
  'who',
  'whos',
  // The "s" of "who's" once the apostrophe is read as a space.
  's',
  'what',
  'which',
  'whose',
  'how',
  'is',
  'are',
  'was',
  'the',
  'a',
  'an',
  'of',
  'in',
  'on',
  'at',
  'to',
  'for',
  'from',
  'by',
  'and',
  'or',
  'most',
  'best',
  'top',
  'good',
  'great',
  'better',
  'highest',
  'leader',
  'leaders',
  'league',
  'player',
  'players',
  'team',
  'teams',
  'does',
  'do',
  'has',
  'have',
  'gets',
  'get',
  'me',
  'show',
  'this',
  'season',
  'year'
])

/**
 * Words that ask for the bottom of a board ("worst passer", "fewest steals"). The list answers only
 * for the leaders, so a text holding one matches no question and says so: never the best in its place.
 */
const LOWEST = new Set([
  'worst',
  'fewest',
  'fewer',
  'least',
  'less',
  'lowest',
  'lower',
  'bottom',
  'weakest',
  'poorest'
])

/** Whether the text asks for the bottom of a board, which no question answers. */
export const asksForLowest = (text: string): boolean => wordsOf(text).some((w) => LOWEST.has(w))

/**
 * A word as matching reads it: folded, its plural or ending dropped ("blocks", "blocking" and
 * "block" are one), so a reader need not guess the list's own form.
 */
export function stem(word: string): string {
  if (word.length <= 3) return word
  if (word.endsWith('ing') && word.length > 5) return word.slice(0, -3)
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`
  if (word.endsWith('es') && /(ss|sh|ch|x)es$/.test(word)) return word.slice(0, -2)
  if (word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  return word
}

/** A text's words, folded and stemmed: "Who blocks shots?" is `who block shot`. */
export function wordsOf(text: string): string[] {
  return searchKey(text.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' '))
    .split(/\s+/)
    .filter(Boolean)
    .map(stem)
}

const contains = (hay: readonly string[], needle: readonly string[]): boolean => {
  if (needle.length === 0 || needle.length > hay.length) return false
  for (let i = 0; i + needle.length <= hay.length; i++) {
    if (needle.every((w, j) => hay[i + j] === w)) return true
  }
  return false
}

/**
 * How well a question answers what is typed. It counts at all when a phrase of it is held whole ("shot
 * blocker" in "best shot blocker"), or, for a text that reads as a question (`asQuestion`), when every
 * word of substance typed is one of its words ("who blocks" for "Who blocks the most shots?"); a name
 * typed alone ("Ball", "Long") is not a question. Then the more of the typed words it knows the better,
 * all of them best, and the longer phrase breaks a tie: so "who scores the most efficiently" is true
 * shooting, not points, whose phrase it holds but whose words leave "efficiently" over. Zero when it
 * does not count.
 */
export function questionScore(
  question: Question,
  typed: readonly string[],
  asQuestion = true
): number {
  const phrases = [question.ask, ...question.words].map(wordsOf)
  let phrase = 0
  for (const p of phrases) {
    if (p.some((w) => !STOP.has(w)) && contains(typed, p)) phrase = Math.max(phrase, p.length)
  }
  const substance = typed.filter((w) => !STOP.has(w))
  const known = new Set(phrases.flat())
  const covered = substance.filter((w) => known.has(w)).length
  const all = substance.length > 0 && covered === substance.length
  if (phrase === 0 && !(all && asQuestion)) return 0
  return (all ? 100 : 0) + covered * 10 + phrase
}

/**
 * The most words of one of the question's phrases the text holds whole, in order: 3 for "who runs
 * the most miles" ("runs the most"), 1 for "who is Miles" ("miles"), 0 for "who is Ball", whose "ball"
 * the question knows only inside "ball dominant". A phrase of stop words alone does not count.
 */
export function questionPhrase(question: Question, typed: readonly string[]): number {
  let most = 0
  for (const p of [question.ask, ...question.words].map(wordsOf)) {
    if (p.some((w) => !STOP.has(w)) && contains(typed, p)) most = Math.max(most, p.length)
  }
  return most
}

/** Whether the text reads as a question, so finding none is worth saying. */
export function looksLikeQuestion(text: string): boolean {
  const t = text.trim()
  if (t.endsWith('?')) return true
  const first = wordsOf(t)[0]
  return ['who', 'whos', 'which', 'what', 'whose', 'how', 'best', 'most', 'top'].includes(first)
}

/**
 * Words a reader may put before a name ("who is luka", "show me Duke", "where is the standings"),
 * taken off before names and screens are searched.
 */
const LEADING = /^\s*(?:who\s+is|who['’]?s|where\s+is|where['’]?s|show\s+me|find)\s+/i

/**
 * The name in a text that may lead with "who is" or "find", then "the", and end with a question
 * mark: the text without them.
 */
export const nameIn = (text: string): string => {
  const rest = text
    .replace(LEADING, '')
    .replace(/^\s*the\s+/i, '')
    .replace(/[\s?!.]+$/u, '')
  return rest.trim() ? rest : text
}

/**
 * The question the text asks, from the written list, among those the league can be asked
 * (`asked`); null when none answers it, and for a text asking for the worst (`asksForLowest`). A tie
 * goes to the list's order.
 */
export function matchQuestion(
  text: string,
  asked: readonly Question[] = QUESTIONS
): Question | null {
  const typed = wordsOf(text)
  if (typed.length === 0 || typed.some((w) => LOWEST.has(w))) return null
  const asQuestion = looksLikeQuestion(text)
  let best: Question | null = null
  let score = 0
  for (const q of asked) {
    const s = questionScore(q, typed, asQuestion)
    if (s > score) {
      best = q
      score = s
    }
  }
  return best
}

/**
 * The questions a league is asked: those with a metric it has (`metricOf`). A question of a category
 * the league lacks (play types outside the NBA) is not offered; one whose metric the season does not
 * cover still is, and answers with the reason.
 */
export function questionsFor(
  byId: ReadonlyMap<string, MetricInfo>,
  list: readonly Question[] = QUESTIONS
): Question[] {
  return list.filter((q) => metricOf(q, byId) !== null)
}

/** How many questions are offered before anything is typed: the empty box's and the home's chips. */
export const ASK_ROWS = 6

/**
 * The questions offered before anything is asked, the same in the empty box and as the league home's
 * chips (T1910): the first of the written list the league can be asked, in the list's order.
 */
export function askFirst(byId: ReadonlyMap<string, MetricInfo>): Question[] {
  return questionsFor(byId).slice(0, ASK_ROWS)
}

/** The metric a question reads in the league: the first of its metrics the league has. */
export function metricOf(q: Question, byId: ReadonlyMap<string, MetricInfo>): MetricInfo | null {
  for (const id of q.metrics) {
    const info = byId.get(id)
    if (info && !info.unavailable) return info
  }
  return null
}

// ---- Names, statistics, screens ----

export interface PlayerHit {
  kind: 'player'
  id: string
  name: string
  /** Their last team and season: "DAL · 2025-26". */
  detail: string
  /** The season their page opens in: their last. */
  season: number
}

export interface TeamHit {
  kind: 'team'
  id: string
  name: string
  detail: string
}

export interface MetricHit {
  kind: 'metric'
  id: string
  name: string
  short: string
  /** Who it is of and where it sits: "Players · Defense › Blocks". */
  detail: string
  /** Why the league has no value for it, in the catalogue's words; null when it has. */
  missing: string | null
}

export interface ScreenHit {
  kind: 'screen'
  id: string
  name: string
  detail: string
  screen: StatsScreen
  exploreTab?: ExploreTab
}

export type Hit = PlayerHit | TeamHit | MetricHit | ScreenHit

export interface Found<T> {
  rows: T[]
  /** Matches past the rows listed. */
  more: number
}

/**
 * Where a name holds the typed text: 0 the whole name or its start, 1 a word's start ("doncic" in
 * "Luka Doncic"), 2 inside a word; -1 nowhere.
 */
export const matchRank = (name: string, needle: string): number => matchKey(searchKey(name), needle)

/** `matchRank` on a name already folded. */
function matchKey(key: string, needle: string): number {
  if (!needle) return -1
  if (key.startsWith(needle)) return 0
  if (key.includes(` ${needle}`)) return 1
  return needle.length >= INSIDE_MIN && key.includes(needle) ? 2 : -1
}

/** A folded search, its spaces made one: "karl  anthony" is "karl anthony". */
const needleOf = (text: string): string => searchKey(text.trim()).replace(/\s+/g, ' ')

const take = <T>(ranked: { hit: T; rank: number; at: number }[], limit: number): Found<T> => {
  ranked.sort((a, b) => a.rank - b.rank || a.at - b.at)
  return {
    rows: ranked.slice(0, limit).map((r) => r.hit),
    more: Math.max(0, ranked.length - limit)
  }
}

/**
 * The players a search finds in the league's index: those whose name starts with it first, then a
 * word of it, then inside it, each in the index's order (newest season first). A name is also read
 * with its hyphens and apostrophes as spaces (`PlayerIndex.spaced`), so "karl anthony" finds
 * Karl-Anthony Towns and "de aaron" De'Aaron Fox as "karlanthony" and "deaaron" do; the better of the
 * two places counts, ranked as any other. Only the rows listed are built: a college index holds some
 * 20,000 names, and a keystroke matching thousands builds six.
 */
export function findPlayers(
  index: PlayerIndex | null,
  text: string,
  league: League,
  limit: number = JUMP_ROWS.player
): Found<PlayerHit> {
  const needle = needleOf(text)
  if (!index || needle.length < JUMP_MIN || !nameLike(text)) return { rows: [], more: 0 }
  // The matches by place (start, word, inside), each already in the index's order.
  const byRank: number[][] = [[], [], []]
  const { keys, spaced } = index
  for (let i = 0; i < keys.length; i++) {
    let rank = matchKey(keys[i], needle)
    const other = spaced?.[i]
    if (other !== undefined && other !== keys[i]) {
      const r = matchKey(other, needle)
      if (r >= 0 && (rank < 0 || r < rank)) rank = r
    }
    if (rank >= 0) byRank[rank].push(i)
  }
  const found = byRank.flat()
  const rows = found.slice(0, limit).map((i): PlayerHit => {
    const p = index.players[i]
    return {
      kind: 'player',
      id: p.id,
      name: p.name,
      detail: [p.team, league.seasonLabel(p.lastSeason)].filter(Boolean).join(' · '),
      season: p.lastSeason
    }
  })
  return { rows, more: Math.max(0, found.length - limit) }
}

/** The teams a search finds among the latest season's, as a team chooser finds them. */
export function findTeams(
  teams: readonly StatsTeam[],
  text: string,
  limit: number = JUMP_ROWS.team
): Found<TeamHit> {
  if (searchKey(text.trim()).length < JUMP_MIN || !nameLike(text)) return { rows: [], more: 0 }
  const found = matchTeams(teamChoices(teams), text)
  const rows = found.slice(0, limit).map((t): TeamHit => ({
    kind: 'team',
    id: t.id ?? t.value,
    name: t.name,
    detail: [t.code, t.conference].filter(Boolean).join(' · ')
  }))
  return { rows, more: Math.max(0, found.length - limit) }
}

/**
 * The statistics a search finds: an abbreviation typed whole first ("ts%", "blk"), then a name that
 * starts with it, a word of it, or holds it. Those the league has before those it has not, which say
 * why (the catalogue's own reason) rather than vanish.
 */
export function findMetrics(
  catalogue: readonly MetricInfo[],
  text: string,
  limit: number = JUMP_ROWS.metric
): Found<MetricHit> {
  const needle = searchKey(text.trim())
  if (needle.length < JUMP_MIN) return { rows: [], more: 0 }
  const ranked: { hit: MetricHit; rank: number; at: number }[] = []
  catalogue.forEach((m, i) => {
    if (m.tier === 'stored') return
    const inLabel = matchRank(m.label, needle)
    const named = searchKey(m.short) === needle ? 0 : inLabel < 0 ? -1 : inLabel + 1
    if (named < 0) return
    const placed = m.categories?.[0]
    ranked.push({
      hit: {
        kind: 'metric',
        id: m.id,
        name: m.label,
        short: m.short,
        detail: [
          m.entity === 'player' ? 'Players' : 'Teams',
          placed ? placementLabel(placed) : null
        ]
          .filter(Boolean)
          .join(' · '),
        missing: m.unavailable ?? null
      },
      // Those the league has first: one it lacks ranks after every one it has.
      rank: named + (m.unavailable ? 10 : 0),
      at: i
    })
  })
  return take(ranked, limit)
}

/** The screens of a league, each with the words a reader may know it by. */
export const JUMP_SCREENS: readonly (Omit<ScreenHit, 'kind'> & { also: readonly string[] })[] = [
  {
    id: 'home',
    name: 'Leaderboards',
    detail: 'The league home',
    screen: 'home',
    also: ['home', 'leaders']
  },
  {
    id: 'players',
    name: 'Player leaderboards',
    detail: 'Every player, sorted',
    screen: 'players',
    also: ['player board', 'rankings']
  },
  {
    id: 'teams',
    name: 'Team leaderboards',
    detail: 'Every team, sorted',
    screen: 'teams',
    also: ['team board']
  },
  {
    id: 'player',
    name: 'Players',
    detail: 'A player’s page',
    screen: 'player',
    also: ['player page']
  },
  { id: 'team', name: 'Teams', detail: 'A team’s page', screen: 'team', also: ['team page'] },
  {
    id: 'standings',
    name: 'Standings',
    detail: 'The published tables',
    screen: 'standings',
    also: ['table', 'conference']
  },
  {
    id: 'chart',
    name: 'Chart',
    detail: 'Explore',
    screen: 'explore',
    exploreTab: 'chart',
    also: ['explore', 'scatter', 'plot']
  },
  {
    id: 'compare',
    name: 'Compare',
    detail: 'Explore',
    screen: 'explore',
    exploreTab: 'compare',
    also: ['versus', 'side by side']
  },
  {
    id: 'trends',
    name: 'Trends',
    detail: 'Explore',
    screen: 'explore',
    exploreTab: 'trends',
    also: ['over time', 'by season']
  },
  {
    id: 'games',
    name: 'Games',
    detail: 'A day’s games and box scores',
    screen: 'games',
    also: ['schedule', 'scores', 'box score']
  },
  {
    id: 'favourites',
    name: 'Favourites',
    detail: 'Your teams and players',
    screen: 'favourites',
    also: ['favorites', 'starred']
  },
  {
    id: 'glossary',
    name: 'Glossary',
    detail: 'What every statistic means',
    screen: 'glossary',
    also: ['definitions', 'dictionary']
  },
  {
    id: 'data',
    name: 'Data',
    detail: 'What is loaded, and updates',
    screen: 'data',
    also: ['download', 'update', 'refresh']
  }
]

/** The screens a search finds: by a name's or another word's start. */
export function findScreens(text: string, limit: number = JUMP_ROWS.screen): Found<ScreenHit> {
  const needle = searchKey(text.trim())
  if (needle.length < JUMP_MIN) return { rows: [], more: 0 }
  const ranked: { hit: ScreenHit; rank: number; at: number }[] = []
  JUMP_SCREENS.forEach(({ also, ...s }, i) => {
    const ranks = [s.name, ...also].map((w) => matchRank(w, needle)).filter((r) => r >= 0 && r < 2)
    if (ranks.length === 0) return
    ranked.push({ hit: { kind: 'screen', ...s }, rank: Math.min(...ranks), at: i })
  })
  return take(ranked, limit)
}

// ---- All of it ----

export interface JumpFound {
  /** The question it asks, when the written list holds it. */
  question: Question | null
  /**
   * It reads as a question (or asks for the worst) and the list holds none, and no player or team
   * answers it: the box says so and offers the search.
   */
  noMatch: boolean
  /**
   * A name is typed, not a question ("Ball", "who is Miles"), and players or teams match it: they
   * come before the question's answer, so Enter opens the name.
   */
  namesFirst: boolean
  /**
   * The question is matched by a whole phrase of two or more of its words ("who runs the most
   * miles", "who blocks shots"): its answer comes first even over a name, and while the players are
   * still being read.
   */
  surely: boolean
  players: Found<PlayerHit>
  teams: Found<TeamHit>
  metrics: Found<MetricHit>
  screens: Found<ScreenHit>
}

export interface JumpSources {
  index: PlayerIndex | null
  teams: readonly StatsTeam[]
  catalogue: readonly MetricInfo[]
  byId: ReadonlyMap<string, MetricInfo>
  league: League
}

/** What the text finds, every kind at once. */
export function jumpFind(text: string, from: JumpSources): JumpFound {
  // Every question of the list is heard, those the league cannot be asked too: one of play types in
  // the WNBA answers with why it has none, rather than with the nearest question it has. Words put
  // before a question or a name ("show me who blocks", "who is luka", "find Duke") are taken off when
  // the whole text matches no question.
  const bare = nameIn(text)
  const question = text.trim()
    ? (matchQuestion(text) ?? (bare !== text ? matchQuestion(bare) : null))
    : null
  // A name never loses Enter to a question (the manager's ruling on C1). Names are always searched
  // without the leading words and the question mark, and a player or team found comes first, unless
  // a whole phrase of two or more of the question's words is typed: "who is Miles" lists Miles
  // Bridges first, "who runs the most miles" answers first.
  const name = bare
  const players = findPlayers(from.index, name, from.league)
  const teams = findTeams(from.teams, name)
  const named = players.rows.length + teams.rows.length > 0
  const asked = looksLikeQuestion(text)
  const surely =
    question !== null &&
    Math.max(questionPhrase(question, wordsOf(text)), questionPhrase(question, wordsOf(bare))) >= 2
  return {
    question,
    surely,
    noMatch: question === null && (asked || asksForLowest(text)) && !named,
    namesFirst: question !== null && named && !surely,
    players,
    teams,
    metrics: findMetrics(from.catalogue, name),
    screens: findScreens(name)
  }
}

/** The rows in the order the arrows walk them: players, teams, statistics, screens. */
export const jumpRows = (found: JumpFound): Hit[] => [
  ...found.players.rows,
  ...found.teams.rows,
  ...found.metrics.rows,
  ...found.screens.rows
]

/** Whether a key is Ctrl+K (Cmd+K on a Mac), the box's own. */
export const isJumpKey = (
  e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>
): boolean => (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k'

/**
 * The questions the league home asks as chips (the manager's ruling on T1910): the first of the written
 * list the league can be asked whose statistic is not one of the home's boards, so a chip leads
 * somewhere the home does not already show. Fewer than six where the league has fewer; a board added
 * later drops its chip.
 */
export function askOnHome(
  byId: ReadonlyMap<string, MetricInfo>,
  boards: readonly string[]
): Question[] {
  const shown = new Set(boards)
  return questionsFor(byId)
    .filter((q) => !shown.has(metricOf(q, byId)?.id ?? ''))
    .slice(0, ASK_ROWS)
}

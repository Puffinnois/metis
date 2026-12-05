import type {
  MetricInfo,
  StatsQuery,
  StatsResult,
  StatsRow,
  StatsSeason
} from '@shared/stats/types'
import { statLine, type StatLine } from './dashboard'
import { amongWords, fmtStat, ordinal } from './format'
import { seasonLabel } from './league'
import {
  markOutside,
  outsideReason,
  OVERVIEW_SECTION,
  type OutsideContext,
  positionQuery,
  rankedPool
} from './player'
import {
  defaultType,
  moveToSeason,
  queryScope,
  rangeLabel,
  seasonOf,
  seasonTypes,
  typeLabel,
  type SeasonType,
  type StatsScope
} from './scope'
import { ROW_LIMIT } from './leaderboard'
import { RATINGS_SECTION, teamPoolQuery, teamRecord, type TeamGame } from './team'
import { belowSample } from './pageTheme'
import type { LinkTarget } from '@/lib/linkRest'

/**
 * The peek (T1913, D59): a card on a player's or a team's name with the season line in the scope on
 * screen, three percentile bars, the star, Compare and Open. These shape it from reads the player and
 * team pages already make, with the same query text, so a page read ahead answers its card too. No
 * new statistic: every figure here is on the page the card opens.
 */

/** A card's subject, from the link it opens on (`peekTargetOf`). */
export interface PeekTarget {
  entity: 'player' | 'team'
  id: string
  /** The link's text, shown until the reads give the name. */
  name: string
  /** The season the name belongs to where it is not the screen's (a box score's game). */
  season?: number
  /** That game's season type: a playoff box score's names read the playoffs. */
  seasonType?: string
}

/**
 * The card a link stands for: a player's or a team's of the league on screen (a game has none, nor a
 * link into another league). Its season is the nearest `data-season` around it (a box score's game),
 * else the screen's; its name is the link's text until the reads give it.
 */
export function peekTargetOf(
  link: LinkTarget,
  element: HTMLElement,
  league: string
): PeekTarget | null {
  if (link.kind === 'game' || link.league !== league) return null
  const holder = element.closest<HTMLElement>('[data-season]')
  const season = Number(holder?.dataset.season)
  const type = holder?.dataset.seasonType
  return {
    entity: link.kind,
    id: link.id,
    // A row carrying the link names its subject in `data-name`; its whole text has its figures too.
    name: element.dataset.name ?? element.textContent?.trim() ?? '',
    ...(Number.isFinite(season) && season > 0 ? { season } : {}),
    ...(type ? { seasonType: type } : {})
  }
}

/**
 * The card opens this long after the link's own rest (T1909's `REST_MS`, 150 ms): 300 ms in all from
 * the pointer settling on a name, the canvas card's figure. The page is read ahead at the link's rest,
 * so by the time the card opens its reads are in.
 */
export const CARD_AFTER_REST_MS = 150
/** The time to travel from the name into its card (or back) before leaving closes it. */
export const LEAVE_MS = 180

/**
 * The card's scope: the screen's (its season, type and range), in the name's own season where it has
 * one. A move to another season keeps the type it has and drops a date range, as the scope bar does.
 */
export function peekScope(
  screen: StatsScope,
  target: Pick<PeekTarget, 'season' | 'seasonType'>,
  seasons: StatsSeason[]
): StatsScope {
  if (target.season === undefined) return screen
  // A name with its own season (a box score's game) reads that game's season and season type, whole:
  // never the screen's type or date range, which belong to another season or another question.
  const moved = moveToSeason(screen, target.season, seasons)
  const types = seasonTypes(seasonOf(seasons, target.season))
  const type = target.seasonType as SeasonType | undefined
  return {
    season: target.season,
    seasonType: type && types.includes(type) ? type : moved.seasonType,
    range: { kind: 'season' }
  }
}

/**
 * "2024-25", with the type wherever it is not the league's default, not the screen's, or not the one
 * the name asked for (a preseason game falls back to a type its season lists: the card names what it
 * shows), and the range where it is not the whole season.
 */
export function scopeWords(
  scope: StatsScope,
  entity: PeekTarget['entity'],
  screen?: StatsScope,
  asked?: string
): string {
  const parts = [seasonLabel(scope.season)]
  const named =
    scope.seasonType !== defaultType() ||
    (screen !== undefined && scope.seasonType !== screen.seasonType) ||
    (asked !== undefined && scope.seasonType !== asked)
  if (named) parts.push(typeLabel(scope.seasonType))
  if (scope.range.kind !== 'season') parts.push(rangeLabel(scope, entity))
  return parts.join(' · ')
}

/**
 * The three bars by position (the card's rule, written down in Plan's T1913 note): a guard's scoring,
 * shooting and share of assists; a forward's scoring, shooting and share of rebounds; a centre's share
 * of rebounds, shooting and blocks. A player with no position takes scoring, shooting and PER. Each is
 * in the Overview's rankings, so the page's one read answers them. A metric the league lacks gives
 * its place to the next of `SPARE`, so every league shows three.
 */
export const PLAYER_BARS: Record<'G' | 'F' | 'C' | 'none', readonly string[]> = {
  G: ['pts', 'ts_pct', 'ast_pct'],
  F: ['pts', 'ts_pct', 'trb_pct'],
  C: ['trb_pct', 'ts_pct', 'blk'],
  none: ['pts', 'ts_pct', 'per']
}
const SPARE = ['per', 'ast', 'reb', 'usg_pct', 'stl']

/** A team's three: its offence, its defence and the two together, from the Ratings section. */
export const TEAM_BARS = ['team_ortg', 'team_drtg', 'team_nrtg'] as const

export function playerBars(
  position: string | null,
  byId: ReadonlyMap<string, MetricInfo>
): string[] {
  const asked =
    PLAYER_BARS[position === 'G' || position === 'F' || position === 'C' ? position : 'none']
  // Before the catalogue answers every metric counts as held.
  const held = (id: string): boolean =>
    byId.size === 0 || (!!byId.get(id) && !byId.get(id)?.unavailable)
  const out = asked.filter(held)
  for (const id of SPARE) {
    if (out.length >= 3) break
    if (!out.includes(id) && held(id)) out.push(id)
  }
  return out.slice(0, 3)
}

/** The player in scope: position, team and games that season. The page's own query (`selfQuery`). */
export function peekSelfQuery(player: string, scope: StatsScope): StatsQuery {
  return {
    entity: 'player',
    metrics: ['min'],
    scope: { ...queryScope(scope, 'player'), players: [player] },
    limit: 1
  }
}

/**
 * The player's position pool per game: the player page's Overview read (the same text while the page
 * shows per game), which holds the line's figures and the bars' percentiles.
 */
export const peekPoolQuery = (position: string | null, scope: StatsScope): StatsQuery =>
  positionQuery(OVERVIEW_SECTION.metrics, position, scope, 'perGame')

/**
 * The line alone, for a player the pool's fetch does not reach (a college season holds thousands,
 * fetched by minutes): their values with no percentile, since they are not ranked among the pool.
 */
export function peekLineQuery(
  player: string,
  scope: StatsScope,
  bars: readonly string[]
): StatsQuery {
  return {
    entity: 'player',
    metrics: [...new Set(['pts', 'reb', 'ast', 'min', ...bars])],
    scope: { ...queryScope(scope, 'player'), players: [player] },
    transform: 'perGame',
    limit: 1
  }
}

/** Every team per game: the team page's Overview read, with the Ratings the bars come from. */
export const peekTeamQuery = (scope: StatsScope, metrics: readonly string[]): StatsQuery =>
  teamPoolQuery([...metrics], scope, 'perGame')

export interface PeekView {
  /** Reading: the name and picture show, the rest holds its room. */
  state: 'reading' | 'none' | 'shown' | 'failed'
  /** "DEN · G": the team and position in scope; a team's record. */
  kicker: string | null
  /** "27.9 PTS · 12.7 REB · 10.2 AST · 70 G"; "No games in this scope". */
  line: string | null
  /** A team's margin per game, green or red. */
  margin: { text: string; tone: 'good' | 'bad' | 'mid' } | null
  bars: StatLine[]
  /** Said once under the bars: what they are among, or why they are not ranked. */
  note: string | null
}

const READING: PeekView = {
  state: 'reading',
  kicker: null,
  line: null,
  margin: null,
  bars: [],
  note: null
}

const count = (n: number): string => fmtStat(n, { unit: 'count', decimals: 0 })

/** The position the card ranks among: the season row's, else the player's own, as the page does. */
export const peekPosition = (
  row: string | null | undefined,
  info: string | null | undefined
): string | null => row ?? info ?? null

/** "PTS and TS% not ranked: below the league's minimum for these stats, on 51 games". */
function unrankedWords(under: readonly StatLine[], games: string): string {
  const names = under.map((b) => b.info?.short ?? b.label)
  const list =
    names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]
  // The games are the sample only where every named bar qualifies by games; a shooting minimum
  // counts makes, which the card does not read.
  const byGames = under.every((b) => b.info?.qualifyBy === 'games')
  return `${list} not ranked: below the league's minimum for ${under.length === 1 ? 'this stat' : 'these stats'}${byGames ? `, on ${games}` : ''}`
}

/** "27.9 PTS · 12.7 REB · 10.2 AST · 70 G", per game, the figures the row holds. */
export function playerLine(row: StatsRow, byId: ReadonlyMap<string, MetricInfo>): string {
  const parts: string[] = []
  for (const id of ['pts', 'reb', 'ast']) {
    const info = byId.get(id)
    const v = row.values[id]?.value ?? null
    if (v === null || !info) continue
    parts.push(`${fmtStat(v, info, 'perGame')} ${info.short}`)
  }
  parts.push(`${count(row.games)} G`)
  return parts.join(' · ')
}

/**
 * The card's words for a player missing from a pool that holds every player of the position (the NBA
 * and the WNBA: `outside` absent), as before the colleges' own reads: the line read's figures, each
 * bar unranked, and a reason only where the reads establish it. Below the sample from the player's own
 * flags; outside the fetch only when the pool came back full and the season row has a position, since
 * the engine filters the pool on that row's position and a row with none is never in it. Anything
 * else is "Not ranked" with no cause.
 */
function outsideWords(
  bars: StatLine[],
  row: StatsRow,
  pool: StatsResult,
  me: StatsRow,
  games: string,
  byId: ReadonlyMap<string, MetricInfo>
): Pick<PeekView, 'state' | 'line' | 'margin' | 'bars' | 'note'> {
  const valued = bars.map((b) => row.values[b.metric]).filter((v) => v && v.value !== null)
  const belowAll = valued.length > 0 && valued.every((v) => !v?.qualified)
  const poolFull = pool.rows.length >= ROW_LIMIT && !!me.position
  const note = belowAll
    ? `Not ranked: below the qualifying sample, on ${games}`
    : poolFull
      ? `Not ranked here: outside the ${count(ROW_LIMIT)} players with the most minutes, which the rankings read`
      : 'Not ranked'
  return { state: 'shown', line: playerLine(row, byId), margin: null, bars, note }
}

/**
 * A player's card from the page's reads: `self` names their position, team and games in scope (no row:
 * no games); `pool` is the position's pool per game, ranked as the page ranks it; `line` the fallback
 * read for a player the pool's fetch does not reach. Below the sample the bars keep their values and
 * draw empty tracks, with the reason said once and the sample beside it; never a made-up percentile.
 */
export function playerPeek(args: {
  id: string
  self: StatsResult | null
  pool: StatsResult | null
  line: StatsResult | null
  byId: ReadonlyMap<string, MetricInfo>
  /** The player's own position (`usePlayerInfo`), where their season row has none, as the page has it. */
  infoPosition?: string | null
  /**
   * Where the page reads a missing player's own figures (`League.manyRows`, the colleges): what
   * decides why they are missing, so the card says what the page says. Absent elsewhere: the card
   * keeps its own words for a player missing from a pool that holds every player.
   */
  outside?: OutsideContext
  error?: string | null
}): PeekView {
  const { id, self, pool, line, byId } = args
  if (args.error) return { ...READING, state: 'failed', line: args.error }
  if (!self) return READING
  const me = self.rows.find((r) => r.id === id)
  if (!me) return { ...READING, state: 'none', line: 'No games in this scope' }
  const position = peekPosition(me.position, args.infoPosition)
  const kicker = [me.team, position].filter(Boolean).join(' · ') || null
  if (!pool) return { ...READING, kicker }
  const ranked = rankedPool(pool, position)
  const inPool = ranked.rows.find((r) => r.id === id)
  const metrics = playerBars(position, byId)
  if (!inPool && !line) return { ...READING, kicker }
  const row = inPool ?? line?.rows.find((r) => r.id === id)
  if (!row) return { ...READING, state: 'none', kicker, line: 'No games in this scope' }
  const from = inPool ? ranked : (line as StatsResult)
  const games = `${count(row.games)} ${row.games === 1 ? 'game' : 'games'}`
  const among = `Percentiles among qualified ${amongWords(position)}`
  // Outside the pool nothing is ranked: the line read's own figures carry no percentile to show.
  const lines = metrics.map((m) => {
    const l = statLine(m, from, row, byId, 'perGame', position)
    return inPool ? l : { ...l, percentile: null, rank: null }
  })
  if (!inPool && !args.outside)
    return { ...outsideWords(lines, row, pool, me, games, byId), kicker }
  // Where the page reads them alone (the colleges), the card says what the page says, bar by bar:
  // why, from their own row (`outsideReason`), on each bar the pool would rank (`markOutside`), and
  // with no reason established such a bar is simply not ranked (`noRank`); a bar under its sample
  // stays an empty track, as for a player in the pool.
  const bars = inPool
    ? lines
    : markOutside(
        [{ title: '', lines }],
        from,
        id,
        position,
        outsideReason(pool, row, args.outside as OutsideContext)
      )[0].lines
  // Under every bar's sample: not ranked at all. Under some (a statistic with the league's own
  // minimum, D33): those bars are named, so two empty tracks on a regular never read as broken. The
  // minimum itself is scaled to the team games in scope by the engine and is not in the reads, so
  // the note names the bars and the player's games, not the figure they fall short of.
  const under = bars.filter((b) => belowSample(b))
  const shown = bars.filter((b) => b.percentile !== null).length
  // Outside the pool, a bar that would rank carries its reason (the group line, or its own slot), so
  // the note speaks only for the bars under their sample, in the pool player's words. With no reason
  // established, "Not ranked" stands for the bars that would rank. No bar with a value: nothing.
  // Bars that hold a value and would rank: a bar with no value and a coverage reason is not one.
  const would = bars.filter((b) => b.value !== '—' && (b.missing !== null || b.noRank)).length
  const plain = bars.some((b) => b.noRank)
  const note = !inPool
    ? under.length > 0 && would === 0
      ? `Not ranked: below the qualifying sample, on ${games}`
      : under.length > 0
        ? plain
          ? `Not ranked. ${unrankedWords(under, games)}`
          : unrankedWords(under, games)
        : plain
          ? 'Not ranked'
          : null
    : under.length > 0 && shown === 0
      ? `Not ranked: below the qualifying sample, on ${games}`
      : under.length > 0
        ? `${among}. ${unrankedWords(under, games)}`
        : among
  return { state: 'shown', kicker, line: playerLine(row, byId), margin: null, bars, note }
}

/**
 * A team's card: the record and points from the season's final scores (as the team page's band), the
 * Ratings' three bars from the page's pool. With no game played in scope it says so, and no bars.
 */
export function teamPeek(args: {
  id: string
  games: readonly TeamGame[] | null
  pool: StatsResult | null
  byId: ReadonlyMap<string, MetricInfo>
  error?: string | null
}): PeekView {
  const { id, games, pool, byId } = args
  if (args.error) return { ...READING, state: 'failed', line: args.error }
  if (!games) return READING
  const kicker = null
  const rec = teamRecord(games)
  if (rec.margin === '—')
    return { ...READING, state: 'none', kicker, line: 'No games in this scope' }
  const line = `${rec.record} · ${rec.pointsPerGame} scored · ${rec.allowedPerGame} allowed`
  const margin = { text: `${rec.margin} margin`, tone: rec.tone ?? 'mid' } as const
  if (!pool) return { ...READING, kicker, line, margin }
  const row = pool.rows.find((r) => r.id === id)
  // A team the league does not rank (a college outside Division I, which plays some of its games):
  // its record stands, and no bar is drawn for ratings it has none of.
  if (!row) {
    return {
      state: 'shown',
      kicker,
      line,
      margin,
      bars: [],
      note: `Not ranked: not among the ${count(pool.rows.length)} teams the league ranks`
    }
  }
  const bars = TEAM_BARS.map((m) => statLine(m, pool, row, byId, 'perGame', null))
  const note = `${RATINGS_SECTION.note}. Percentiles among ${count(pool.rows.length)} teams`
  return { state: 'shown', kicker, line, margin, bars, note }
}

/** What a screen reader hears of the card: the same facts in one sentence. */
export function peekSummary(name: string, scope: string, view: PeekView): string {
  const bars = view.bars
    .map((b) =>
      b.percentile !== null
        ? `${b.label} ${b.value}, ${ordinal(Math.round(b.percentile))} percentile`
        : `${b.label} ${b.value}`
    )
    .join('; ')
  return [name, scope, view.kicker, view.line, view.margin?.text, bars, view.note]
    .filter((x) => !!x)
    .join('. ')
}

/**
 * The card's keys (D59): Space on a focused row opens or closes it, Escape closes it. Nothing else
 * opens it: J, K and the arrows move through a list and leave the card shut.
 */
export function peekKey(e: {
  key: string
  altKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  shiftKey?: boolean
}): 'toggle' | 'close' | 'move' | null {
  if (e.altKey || e.ctrlKey || e.metaKey) return null
  if (e.key === ' ' && !e.shiftKey) return 'toggle'
  if (e.key === 'Escape') return 'close'
  if (MOVES.includes(e.key)) return 'move'
  return null
}
const MOVES = [
  'j',
  'k',
  'J',
  'K',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End'
]

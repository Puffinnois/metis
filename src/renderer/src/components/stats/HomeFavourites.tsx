import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Star } from 'lucide-react'
import { FavouriteStar } from '@/components/stats/FavouriteStar'
import { PlayerHeadshot } from '@/components/pictures/PlayerHeadshot'
import { TeamLogo } from '@/components/pictures/TeamLogo'
import { useAppearance } from '@/lib/appearance'
import type { NavLocation } from '@/lib/navHistory'
import { fitTeamVars, usePageGrounds } from '@/lib/pageGrounds'
import { useFavourites } from '@/lib/stats/favourites'
import { gameWords, sectionSeason } from '@/lib/stats/favouritesPage'
import { useFavouritesSection, type SectionData } from '@/lib/stats/favouritesSection'
import { pairOf } from '@/lib/stats/gameTheme'
import { cardsThatFit, monthDay, playerCard, rowOrder, teamCard } from '@/lib/stats/homeFavourites'
import { typeLabel } from '@/lib/stats/scope'
import { fmtDate } from '@/lib/stats/ratingHistory'
import { teamTheme } from '@/lib/teamTheme'
import { cn } from '@/lib/utils'
import { resolveAppearance } from '@shared/appearance'
import type { Favourite } from '@shared/favourites'
import { leagueOf, type LeagueId } from '@shared/leagues'
import { useLinkRest } from '@/lib/linkRest'
import type { MetricInfo, StatsGame, StatsResult } from '@shared/stats/types'
import { MarkChip } from '@/components/stats/Mark'
import { fmtStat } from '@/lib/stats/format'
import {
  CARD_LEADS,
  cardLead,
  cardLeadsIn,
  markName,
  cardMark,
  careerHighGames,
  leadBoard,
  leaderQuery,
  leadWords,
  wholeCareer
} from '@/lib/stats/marks'
import type { StatsScope } from '@/lib/stats/scope'
import { usePlayerGames, useStatsQuery } from '@/lib/stats/useStats'

/** No leads: the home's scope cannot carry one. */
const NO_LEADERS: (StatsResult | null)[] = []

/**
 * The favourites the row reads: more than fit in one row on the widest window, so a wider window shows
 * more without another read. The rest are one step away on the Favourites page.
 */
export const READ_MAX = 12

/** A card's least width and the gap between cards, in pixels: the grid's and `cardsThatFit`'s. */
const CARD_MIN = 300
const CARD_GAP = 12

/** One Tab stop each, with the ring the app's other controls show. */
const focusRing = 'rounded-[3px] outline-none focus-visible:shadow-[0_0_0_2px_var(--ring)]'
const linkClass = cn('min-w-0 cursor-pointer truncate text-left hover:underline', focusRing)

/** "Playoffs · ": the game's type where it is not the regular season, in the league's words. */
const typeTag = (g: StatsGame): string =>
  g.type === 'regular' || g.type === 'preseason' ? '' : `${typeLabel(g.type)} · `

/**
 * The home's row of the reader's favourites of the league (T1912): each team's last game, record and
 * next game, each player's last game line, every name and game one step from its page. Its reads start
 * after the home's first frame and run beside the boards' (each read its own connection in the worker),
 * so the boards never wait on it; the cards keep their room while they load, so nothing moves.
 *
 * The row lists the favourites as they were when the home opened: a star taken away on a card leaves
 * the card where it is with its star empty, as on any board row, and pressing it again stars them back.
 * Nothing moves under the pointer and nothing is read; the card leaves the next time the home opens.
 */
export function HomeFavourites({
  league,
  season,
  leadsIn = false,
  version,
  byId,
  onOpenPage
}: {
  league: LeagueId
  season: number
  /** Whether the home's scope can carry a lead: a whole season of the league's own type (T1908). */
  leadsIn?: boolean
  version: string | null
  /** The catalogue, for the cards' league leads (T1908); none, no leads. */
  byId?: ReadonlyMap<string, MetricInfo>
  onOpenPage?: (to: NavLocation) => void
}): React.JSX.Element | null {
  const { all, ready, isFavourite } = useFavourites()
  const mine = useMemo(() => rowOrder(all[league] ?? []), [all, league])
  // The list the row was opened with, for this league; taken again only while it is empty, so a first
  // favourite starred on a board shows here at once.
  const [held, setHeld] = useState<{ league: LeagueId; list: Favourite[] } | null>(null)
  const take =
    ready &&
    (held === null || held.league !== league || (held.list.length === 0 && held.list !== mine))
  if (take) setHeld({ league, list: mine })
  const list = useMemo(
    () => (!take && held ? held.list : ready ? mine : []),
    [take, held, ready, mine]
  )
  // The row's width, measured before the first paint and on every resize: it shows the cards that fit
  // in one row, so it is never taller than one card.
  const hasRow = ready && list.length > 0
  const gridRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = gridRef.current
    if (!el) return
    setWidth(el.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => setWidth(el.clientWidth))
    watch.observe(el)
    return () => watch.disconnect()
  }, [hasRow])
  // After the first frame, so the boards are painted before the row asks for anything.
  const [painted, setPainted] = useState(false)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => setPainted(true), 0)
    })
    return () => {
      cancelAnimationFrame(frame)
      if (timer) clearTimeout(timer)
    }
  }, [])
  const read = useMemo(() => list.slice(0, READ_MAX), [list])
  const section = useFavouritesSection(
    league,
    read,
    painted && read.length > 0,
    version,
    season,
    true
  )
  useEffect(() => {
    if (section.status === 'ready' && read.length) performance.mark('home-favourites-ready')
  }, [section.status, read.length])
  // The league's leaders on the headline figures, for the cards' marks (T1908): read once the
  // cards' own reads are in, from the boards' own reads of the season's whole regular season (or
  // every counted game, D45), and only where the home's scope is that (`leadsIn`).
  const own = leagueOf(league)
  const whole: StatsScope = {
    season,
    seasonType: own.defaultType === 'counted' ? 'counted' : 'regular',
    range: { kind: 'season' }
  }
  const leadsOn =
    leadsIn && section.status === 'ready' && read.some((f) => f.kind === 'player') && !!byId
  const lq = CARD_LEADS.map((m) =>
    leadsOn && byId ? leaderQuery(leadBoard('player', m, 'perGame', byId), whole, byId) : null
  )
  const l0 = useStatsQuery(lq[0], version, { keepLast: false })
  const l1 = useStatsQuery(lq[1], version, { keepLast: false })
  const l2 = useStatsQuery(lq[2], version, { keepLast: false })
  const l3 = useStatsQuery(lq[3], version, { keepLast: false })
  const leaders = [l0.result, l1.result, l2.result, l3.result]
  if (!ready) return null
  const name = leagueOf(league).name
  const open = (to: NavLocation): void => onOpenPage?.(to)
  if (list.length === 0) {
    return (
      <p
        data-home-favourites="empty"
        className="m-0 flex items-center gap-1.5 px-8 pt-4 text-[13px] text-fg-2"
      >
        No {name} favourites yet. Star a team or a player with
        <Star role="img" aria-label="the star" className="size-3.5 text-fg-3" strokeWidth={2} />
        beside their name, on any board or page, to follow them here.
      </p>
    )
  }
  // As many columns as the width holds, whatever the number of cards: a single card keeps a card's width.
  const cols = cardsThatFit(width, READ_MAX, CARD_MIN, CARD_GAP)
  const shown = read.slice(0, cols)
  // The link counts the favourites whenever some are not on a starred card: more than fit, or a card's
  // star taken away (its count follows at once).
  const starredShown = shown.filter((f) => isFavourite(f.kind, f.id)).length
  const current = section.season !== null && section.season.season === section.latest
  const latest = section.through !== null && current
  return (
    <section
      aria-label="Your favourites"
      data-home-favourites={section.status}
      className="flex flex-col gap-2.5 px-8 pt-[18px]"
    >
      <div className="flex items-baseline gap-3">
        <h2 className="lg-display m-0 leading-none" style={{ fontSize: 'var(--lg-h2)' }}>
          Yours
        </h2>
        <span className="text-[12px] text-fg-3">
          {section.status !== 'ready' || !section.season
            ? 'Last games'
            : latest
              ? `Last games · data through ${fmtDate(section.through!)}`
              : current
                ? // The latest season, with no game in the data yet: its cards still look ahead.
                  'Last games · none in the data yet'
                : `Last games of ${sectionSeason(league, section.season.season)}`}
        </span>
        <button
          type="button"
          onClick={() => open({ league, screen: 'favourites', team: null, player: null })}
          className={cn(
            'ml-auto cursor-pointer text-[12px] font-semibold whitespace-nowrap text-[var(--lg-second-ink)] hover:underline',
            focusRing
          )}
        >
          {mine.length > starredShown ? `All ${mine.length} favourites →` : 'All favourites →'}
        </button>
      </div>
      <div
        ref={gridRef}
        className="grid gap-3"
        data-home-fav-cols={cols}
        style={{
          gridTemplateColumns: `repeat(${Math.max(1, cols)}, minmax(0, 1fr))`,
          display: section.status === 'error' ? 'none' : undefined
        }}
      >
        {section.status !== 'error' &&
          shown.map((f) =>
            section.status !== 'ready' ? (
              <Placeholder key={`${f.kind}:${f.id}`} />
            ) : f.kind === 'team' ? (
              <TeamCard key={`t:${f.id}`} fav={f} section={section} open={open} />
            ) : (
              <PlayerCard
                key={`p:${f.id}`}
                fav={f}
                section={section}
                open={open}
                version={version}
                leaders={leadsOn ? leaders : NO_LEADERS}
                leadSeason={season}
                byId={byId}
              />
            )
          )}
      </div>
      {section.status === 'error' && (
        <p className="m-0 text-[12.5px] text-bad" data-home-favourites-error="">
          Your favourites could not be read: {section.error}
        </p>
      )}
    </section>
  )
}

/** The card's room while its reads are under way: the same height, so the boards below do not move. */
function Placeholder(): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      data-home-fav-placeholder=""
      className="flex h-[110px] items-center gap-3 rounded-[var(--lg-radius)] border border-line bg-panel px-4"
    >
      <div className="size-11 flex-none animate-pulse rounded-full bg-panel-2" />
      <div className="flex flex-1 flex-col gap-2">
        <div className="h-2.5 w-2/3 animate-pulse rounded-sm bg-panel-2" />
        <div className="h-2.5 w-1/2 animate-pulse rounded-sm bg-panel-2" />
      </div>
    </div>
  )
}

/** A team's colours as the screens draw them (teamTheme), its marks fitted again to this page. */
function useTeamVars(section: SectionData, teamId: string | null): Record<string, string> {
  const { stored, system } = useAppearance()
  const applied = resolveAppearance(stored, system)
  const grounds = usePageGrounds()
  const team = teamId ? section.season?.teams.find((t) => t.id === teamId) : undefined
  return useMemo(() => {
    const vars = teamTheme(pairOf(team), section.league, applied.theme, applied.intensity).vars
    return fitTeamVars(
      { '--team': vars['--team'], '--team-ink': vars['--team-ink'] },
      grounds,
      applied.theme === 'dark'
    )
  }, [team, section.league, applied.theme, applied.intensity, grounds])
}

function Shell({
  kind,
  fav,
  vars,
  picture,
  league,
  onOpen,
  children
}: {
  kind: 'team' | 'player'
  fav: Favourite
  vars: Record<string, string>
  picture: React.ReactNode
  /** The league whose page the name opens. */
  league: LeagueId
  onOpen: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const rest = useLinkRest({ kind, id: fav.id, league })
  return (
    <article
      aria-label={fav.name}
      data-home-fav={kind}
      style={vars as React.CSSProperties}
      className="relative flex h-[110px] items-center gap-3 overflow-hidden rounded-[var(--lg-radius)] border border-line bg-panel py-2.5 pr-3 pl-4"
    >
      {/* The team's colour, as a mark: fitted to 3:1 on the panel. */}
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-1"
        style={{ background: 'var(--team)' }}
      />
      {picture}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <FavouriteStar kind={kind} id={fav.id} name={fav.name} />
          <button
            type="button"
            {...rest}
            onClick={onOpen}
            title={kind === 'player' ? `Open ${fav.name}’s page` : `Open the ${fav.name}`}
            className={cn(linkClass, 'text-[15px] leading-tight')}
            style={{
              fontFamily: 'var(--lg-name-font)',
              fontWeight: 'var(--lg-name-weight)',
              textTransform: 'var(--lg-name-case)' as React.CSSProperties['textTransform']
            }}
          >
            {fav.name}
          </button>
        </span>
        {children}
      </div>
    </article>
  )
}

/** A game as one press: "W 118–104 vs DEN" and its day, opening the game. */
function GameLink({
  game,
  words,
  open,
  league
}: {
  game: StatsGame
  words: string
  open: (to: NavLocation) => void
  league: LeagueId
}): React.JSX.Element {
  const result = words.startsWith('W ') ? 'W' : words.startsWith('L ') ? 'L' : null
  const rest = useLinkRest({ kind: 'game', id: game.id, league })
  return (
    <button
      type="button"
      title={`Open this game: ${typeTag(game)}${fmtDate(game.date)}, ${words}`}
      aria-label={`${typeTag(game)}${fmtDate(game.date)}: ${words}`}
      data-open-game={game.id}
      {...rest}
      onClick={() =>
        open({
          league,
          screen: 'games',
          team: null,
          player: null,
          game: game.id,
          season: game.season
        })
      }
      className="inline-flex h-[22px] max-w-full min-w-0 cursor-pointer items-center gap-1 rounded-[var(--lg-pill)] bg-panel-2 px-2 text-[12px] font-semibold whitespace-nowrap outline-none hover:bg-hover focus-visible:shadow-[0_0_0_2px_var(--ring)]"
    >
      <span className="flex-none text-fg-2" data-game-day="">
        {typeTag(game)}
        {monthDay(game.date)} ·
      </span>
      {result && (
        <span className={cn('font-extrabold', result === 'W' ? 'text-good' : 'text-bad')}>
          {result}
        </span>
      )}
      <span className="truncate tabular-nums">{result ? words.slice(2) : words}</span>
    </button>
  )
}

function TeamCard({
  fav,
  section,
  open
}: {
  fav: Favourite
  section: SectionData
  open: (to: NavLocation) => void
}): React.JSX.Element {
  const vars = useTeamVars(section, fav.id)
  const team = section.season?.teams.find((t) => t.id === fav.id)
  // A season that is not the latest held is over: no next game to look for.
  const current = section.season !== null && section.season.season === section.latest
  const c = teamCard(fav.id, section.games, section.through, current)
  const label = section.season ? sectionSeason(section.league, section.season.season) : null
  return (
    <Shell
      kind="team"
      fav={fav}
      vars={vars}
      league={section.league}
      onOpen={() =>
        open({
          league: section.league,
          screen: 'team',
          team: fav.id,
          player: null,
          season: section.season?.season
        })
      }
      picture={
        <span className="flex size-11 flex-none items-center justify-center rounded-full bg-white shadow-[0_0_0_1px_var(--line)]">
          <TeamLogo
            league={section.league}
            teamId={fav.id}
            name={fav.name}
            code={team?.code ?? null}
            size={32}
            decorative
          />
        </span>
      }
    >
      {c.last && c.lastWords ? (
        <span className="flex min-w-0">
          <GameLink game={c.last} words={c.lastWords} open={open} league={section.league} />
        </span>
      ) : (
        <span className="text-[12px] text-fg-2">
          {label ? `No game played in ${label}` : 'No game in the data'}
        </span>
      )}
      {/* The record and the next game share the third line, so the dated result has the second. */}
      {(c.record || current) && (
        <span className="truncate text-[12px] text-fg-2">
          {c.record && (
            <span className="font-semibold text-fg" data-record="">
              {c.record}
            </span>
          )}
          {c.record && current && ' · '}
          {current && (
            <span data-next="">
              {c.pending
                ? `${typeTag(c.pending)}${c.pendingWords}: not in the data yet`
                : c.next
                  ? `Next: ${typeTag(c.next)}${c.nextWords}`
                  : 'No next game on the schedule'}
            </span>
          )}
        </span>
      )}
    </Shell>
  )
}

function PlayerCard({
  fav,
  section,
  open,
  version,
  leaders,
  leadSeason,
  byId
}: {
  fav: Favourite
  section: SectionData
  open: (to: NavLocation) => void
  version: string | null
  leaders: (StatsResult | null)[]
  /** The season the leads are read in: a lead shows only on a card whose game is of that season. */
  leadSeason: number
  byId?: ReadonlyMap<string, MetricInfo>
}): React.JSX.Element {
  const c = playerCard(section.players.get(fav.id) ?? [], section.games, section.through)
  // The card's one mark (T1908): a career high in the last game, else a league lead.
  const lastGame = c.kind === 'played' ? c.game.id : null
  const { value: career } = usePlayerGames(
    fav.id,
    version,
    section.status === 'ready' && lastGame !== null
  )
  const own = leagueOf(section.league)
  const high =
    career && lastGame
      ? (careerHighGames(
          career.games,
          wholeCareer(career.games, career.start, own),
          career.gaps
        ).get(lastGame)?.[0] ?? null)
      : null
  const lead =
    byId && cardLeadsIn(leadSeason, c.kind === 'none' ? null : c.game.season)
      ? cardLead(
          leaders,
          CARD_LEADS,
          fav.id,
          byId,
          (m) => (v) => fmtStat(v, byId.get(m) ?? { unit: 'number', decimals: 1 }, 'perGame')
        )
      : null
  const mark = cardMark(high, lead)
  const teamId = c.kind === 'none' ? null : c.team
  const vars = useTeamVars(section, teamId)
  const team = teamId ? section.season?.teams.find((t) => t.id === teamId) : undefined
  const label = section.season ? sectionSeason(section.league, section.season.season) : null
  const lineText =
    c.kind === 'played'
      ? c.line
      : c.kind === 'nobox'
        ? 'Box score not in the data yet'
        : c.kind === 'dnp'
          ? `Did not play${c.reason ? ` · ${c.reason}` : ''}`
          : ''
  return (
    <Shell
      kind="player"
      fav={fav}
      vars={vars}
      league={section.league}
      onOpen={() =>
        open({
          league: section.league,
          screen: 'player',
          team: null,
          player: { id: fav.id, position: null },
          season: section.season?.season
        })
      }
      picture={
        <PlayerHeadshot
          league={section.league}
          playerId={fav.id}
          name={fav.name}
          size={44}
          badge={
            teamId ? (
              <TeamLogo
                league={section.league}
                teamId={teamId}
                name={team?.name ?? ''}
                code={team?.code ?? null}
                size={18}
                tile
                decorative
              />
            ) : undefined
          }
        />
      }
    >
      {c.kind === 'none' ? (
        <span className="text-[12px] text-fg-2">
          {label ? `No game in ${label}` : 'No game in the data'}
        </span>
      ) : (
        <>
          {/* A line in the box score's figures; a state in words, whole in its title where cut. */}
          <span className="flex min-w-0 items-center gap-1.5">
            <span
              className={cn(
                'truncate',
                c.kind === 'played'
                  ? 'font-mono text-[12.5px] font-semibold'
                  : 'text-[12px] font-semibold text-fg-2'
              )}
              data-line=""
              title={lineText}
            >
              {lineText}
            </span>
          </span>
          <span className="flex min-w-0">
            <GameLink
              game={c.game}
              words={gameWords(c.game, teamId)}
              open={open}
              league={section.league}
            />
          </span>
          {/* The mark on its own line, so it never cuts the game's figures (T1908). */}
          {mark && (
            <span className="flex h-[18px] min-w-0 items-center">
              {mark && 'count' in mark && (
                <MarkChip
                  kind="career-high"
                  proof={`Career high in this game: ${mark.value} ${byId?.get(mark.count)?.label.toLowerCase() ?? mark.count}, above every earlier game of the same season type (${mark.of}). Before: ${mark.before}, on ${fmtDate(mark.beforeDate)}.`}
                  spoken={`${mark.value} in their last game, above every earlier game of the same season type (${mark.of}). Before: ${mark.before}, on ${fmtDate(mark.beforeDate)}.`}
                >
                  {/* Named, as a lead is: "Career high in points". */}
                  Career high in {markName(byId?.get(mark.count), mark.count)}
                </MarkChip>
              )}
              {mark && 'lead' in mark && (
                <MarkChip
                  kind="leads"
                  proof={`${leadWords(own)} in ${byId?.get(mark.metric)?.label.toLowerCase() ?? mark.metric}.${mark.lead.second === null ? '' : ` Second: ${fmtStat(mark.lead.second, byId?.get(mark.metric) ?? { unit: 'number', decimals: 1 }, 'perGame')}.`}`}
                  spoken={
                    mark.lead.second === null
                      ? 'The only qualified figure.'
                      : `Second: ${fmtStat(mark.lead.second, byId?.get(mark.metric) ?? { unit: 'number', decimals: 1 }, 'perGame')}.`
                  }
                >
                  {/* Named, so it does not read as the last game's: "Leads the NBA in points". */}
                  {leadWords(own)} in {markName(byId?.get(mark.metric), mark.metric)}
                </MarkChip>
              )}
            </span>
          )}
        </>
      )}
    </Shell>
  )
}

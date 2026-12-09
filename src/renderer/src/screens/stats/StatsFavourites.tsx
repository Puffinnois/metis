import { useContext, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Star } from 'lucide-react'
import { StatsSelect } from '@/components/stats/controls'
import { FavouriteMark } from '@/components/stats/FavouriteStar'
import { HEAT_CELL } from '@/components/stats/LeaderTable'
import { LeagueMark } from '@/components/pictures/LeagueMark'
import { PlayerHeadshot } from '@/components/pictures/PlayerHeadshot'
import { TeamLogo } from '@/components/pictures/TeamLogo'
import { useFavourites } from '@/lib/stats/favourites'
import {
  absentNote,
  allDays,
  gameWords,
  MIN_GAMES,
  listingWords,
  orderRows,
  pageDay,
  pageLeagues,
  pageSubtitle,
  PLAIN,
  plainTint,
  PLAYER_COUNTS,
  PLAYER_PAIRS,
  playerState,
  recordAfter,
  seasonSoFar,
  SHOT_MINIMUM,
  shotTint,
  stepFavouriteDay,
  teamGameOn,
  sectionSeason,
  throughNote,
  tintOf,
  topScorer,
  type GameLine,
  type Ordered,
  type PlayerState,
  type Tint
} from '@/lib/stats/favouritesPage'
import {
  useFavouritesSection,
  useGameListings,
  useTopScorers,
  type SectionData
} from '@/lib/stats/favouritesSection'
import { useLeagueDownloads } from '@/lib/stats/downloads'
import { fullDay } from '@/lib/stats/scope'
import { keepFavouritesDay, SessionContext } from '@/lib/stats/session'
import type { NavLocation } from '@/lib/navHistory'
import { cn } from '@/lib/utils'
import { useLinkRest, type LinkTarget } from '@/lib/linkRest'
import type { Favourite } from '@shared/favourites'
import { LEAGUE_IDS, LEAGUES, type LeagueId } from '@shared/leagues'

const LABELS: Record<string, string> = {
  min: 'MIN',
  pts: 'PTS',
  reb: 'REB',
  ast: 'AST',
  stl: 'STL',
  blk: 'BLK',
  tov: 'TOV'
}
const WORDS: Record<string, string> = {
  min: 'minutes',
  pts: 'points',
  reb: 'rebounds',
  ast: 'assists',
  stl: 'steals',
  blk: 'blocks',
  tov: 'turnovers',
  team_pts: 'points',
  opp_pts: 'points allowed',
  team_point_diff: 'margin',
  team_reb: 'rebounds',
  team_ast: 'assists',
  team_tov: 'turnovers'
}
const LOWER = new Set(['tov', 'opp_pts', 'team_tov'])
/** A game on the schedule that day with no result in the data loaded (D31: no live data). */
const PENDING = 'Not loaded yet'
const PENDING_TITLE = 'The game is on the schedule for this day and not in the data yet'
const NO_BOX = 'No box score yet'
const NO_BOX_TITLE = 'The game is played; its box score for this team is not in the data yet'

const fmt = (v: number | null, id: string): string => {
  if (v === null) return ''
  if (id === 'plus_minus' || id === 'team_point_diff')
    return v > 0 ? `+${Math.round(v)}` : String(Math.round(v))
  return String(Math.round(v))
}
const avgWords = (t: Tint, decimals = 1): string =>
  t.average === null ? '' : ` · season average ${t.average.toFixed(decimals)}`

/**
 * One figure of a card's stat line (T1907, the Favourites board): its key over its value, the cell
 * shaded against the subject's own games on the leaderboard's scale, its title in words.
 */
function StatCell({
  label,
  text,
  title,
  heat
}: {
  label: string
  text: string
  title: string
  heat: Tint['heat']
}): React.JSX.Element {
  return (
    <span
      role="cell"
      title={title}
      data-heat={heat}
      className={cn(
        'flex flex-col items-center gap-0.5 rounded-[4px] pt-[5px] pb-1',
        heat === 'n' ? 'bg-panel-2' : HEAT_CELL[heat]
      )}
    >
      <span className="text-[10px] font-semibold tracking-[0.03em] text-fg">{label}</span>
      <span
        className={cn(
          'font-mono text-[13px] text-fg tabular-nums',
          heat === 'h3' || heat === 'l3' ? 'font-bold' : 'font-medium'
        )}
      >
        {text || '—'}
      </span>
    </span>
  )
}

/** A count: its value, tinted against the subject's own games, its title in words. */
function Cell({
  value,
  id,
  label,
  tint,
  known,
  league
}: {
  value: number | null
  id: string
  label: string
  tint: Tint
  known: boolean
  league: string
}): React.JSX.Element {
  const title = !known
    ? `Not in the ${league} data`
    : value === null
      ? 'Not recorded for this game'
      : `${fmt(value, id)} ${WORDS[id] ?? id}${avgWords(tint)}${tint.place ? ` · ${tint.place}` : PLAIN.has(id) ? ' · not tinted' : ` · fewer than ${MIN_GAMES} games to set it against`}`
  return (
    <StatCell label={label} text={known ? fmt(value, id) : ''} title={title} heat={tint.heat} />
  )
}

/** A made–attempted figure, tinted by its percentage once the attempts reach the minimum. */
function PairCell({
  made,
  attempts,
  label,
  tint,
  minimum,
  known,
  league
}: {
  made: number | null
  attempts: number | null
  label: string
  tint: Tint
  minimum: number
  known: boolean
  league: string
}): React.JSX.Element {
  const pct = made !== null && attempts ? made / attempts : null
  const title = !known
    ? `Not in the ${league} data`
    : made === null || attempts === null
      ? 'Not recorded for this game'
      : `${label} ${made}–${attempts}${pct !== null ? ` (${(100 * pct).toFixed(1)} %)` : ''}${
          attempts < minimum
            ? ` · fewer than ${minimum} attempts: not tinted`
            : tint.place
              ? ` · season ${(100 * (tint.average ?? 0)).toFixed(1)} % in games of ${minimum}+ attempts · ${tint.place}`
              : ` · fewer than ${MIN_GAMES} games of ${minimum}+ attempts to set it against`
        }`
  return (
    <StatCell
      label={label}
      text={known && made !== null && attempts !== null ? `${made}–${attempts}` : ''}
      title={title}
      heat={tint.heat}
    />
  )
}

const linkClass = 'min-w-0 cursor-pointer truncate text-left hover:underline'

interface PlayerRowData {
  state: PlayerState
  lines: GameLine[]
  team: string | null
}

/** The game on a card: the result and the score, opening the game. */
function GameChip({
  words,
  link,
  onOpen
}: {
  words: string
  /** The game the chip opens, for the pointer resting on it. */
  link: LinkTarget
  onOpen: () => void
}): React.JSX.Element {
  const result = words.startsWith('W ') ? 'W' : words.startsWith('L ') ? 'L' : null
  const rest = useLinkRest(link)
  return (
    <button
      type="button"
      title="Open this game"
      {...rest}
      onClick={onOpen}
      className="inline-flex h-[26px] cursor-pointer items-center gap-1 rounded-[var(--lg-pill)] bg-panel-2 px-2.5 text-[12px] font-semibold whitespace-nowrap text-fg hover:bg-hover"
    >
      {result && (
        <span className={cn('font-extrabold', result === 'W' ? 'text-good' : 'text-bad')}>
          {result}
        </span>
      )}
      <span className="font-mono">{result ? words.slice(2) : words}</span>
    </button>
  )
}

/**
 * A favourite with a game that day, as a card (T1907, the Favourites board): the picture, the name
 * and the team, the game and what came of it, then the stat line. The team's colours band its head
 * once they reach the screen; until then it is ruled like the Subtle stance.
 */
function Card({
  kind,
  id,
  name,
  picture,
  sub,
  game,
  state,
  cells,
  foot,
  league,
  onOpen
}: {
  kind: 'player' | 'team'
  id: string
  name: string
  picture: React.ReactNode
  sub: string
  game: React.ReactNode
  state: string
  cells: React.ReactNode
  foot?: string | null
  /** The league whose page the name opens. */
  league: LeagueId
  onOpen: () => void
}): React.JSX.Element {
  const rest = useLinkRest({ kind, id, league })
  return (
    // A row of the section's table: a div, since the row role would override an article's anyway.
    <div
      role="row"
      aria-label={name}
      data-favourite-card={kind}
      className="overflow-hidden rounded-[var(--lg-radius)] border border-line bg-panel"
    >
      <div className="flex items-center gap-3 border-b border-line-2 px-3.5 py-2.5">
        {picture}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5">
            <FavouriteMark kind={kind} id={id} on />
            <button
              type="button"
              className={cn(linkClass, 'text-[17px] leading-tight')}
              style={{
                fontFamily: 'var(--lg-name-font)',
                fontWeight: 'var(--lg-name-weight)',
                textTransform: 'var(--lg-name-case)' as React.CSSProperties['textTransform']
              }}
              title={kind === 'player' ? `Open ${name}’s page` : `Open the ${name}`}
              {...rest}
              onClick={onOpen}
            >
              {name}
            </button>
          </span>
          <span className="truncate text-[11.5px] text-fg-2">{sub}</span>
        </div>
        <div className="flex flex-none flex-col items-end gap-1">
          {game}
          <span className="text-[11.5px] text-fg-2">{state}</span>
        </div>
      </div>
      {cells}
      {foot && <div className="px-3.5 pt-[9px] pb-[11px] text-[12.5px] text-fg-2">{foot}</div>}
    </div>
  )
}

/** A favourite with no game that day, or one not loaded yet: a chip. */
function Chip({
  kind,
  id,
  name,
  picture,
  state,
  title,
  league,
  gameId,
  onOpen,
  onOpenGame
}: {
  kind: 'player' | 'team'
  id: string
  name: string
  picture: React.ReactNode
  state: string | null
  title?: string
  /** The league whose pages the chip opens; without it, its links are not read ahead. */
  league?: LeagueId
  /** The day's game `onOpenGame` opens. */
  gameId?: string
  onOpen?: () => void
  /** The day's game, when there is one without a line yet: its state opens it. */
  onOpenGame?: () => void
}): React.JSX.Element {
  const pageRest = useLinkRest(onOpen && league ? { kind, id, league } : null)
  const gameRest = useLinkRest(
    onOpenGame && league && gameId ? { kind: 'game', id: gameId, league } : null
  )
  return (
    <div
      role="row"
      aria-label={name}
      data-favourite-chip={kind}
      title={title}
      className="inline-flex h-[34px] items-center gap-2 rounded-full border border-line bg-panel pr-3 pl-[5px]"
    >
      {picture}
      <FavouriteMark kind={kind} id={id} on />
      {onOpen ? (
        <button
          type="button"
          {...pageRest}
          onClick={onOpen}
          className="cursor-pointer text-[13px] font-semibold hover:underline"
        >
          {name}
        </button>
      ) : (
        <span className="text-[13px] font-semibold">{name}</span>
      )}
      {state &&
        (onOpenGame ? (
          <button
            type="button"
            title="Open this game"
            {...gameRest}
            onClick={onOpenGame}
            className="cursor-pointer text-[12px] text-fg-2 hover:text-fg hover:underline"
            data-open-game=""
          >
            {state}
          </button>
        ) : (
          <span className="text-[12px] text-fg-3">{state}</span>
        ))}
    </div>
  )
}

/** A logo on its white disc, for a chip or a team card. */
function LogoDisc({
  league,
  teamId,
  name,
  code,
  size
}: {
  league: LeagueId
  teamId: string | null
  name: string
  code: string | null
  size: number
}): React.JSX.Element {
  return (
    <span
      className="flex flex-none items-center justify-center rounded-full bg-white shadow-[0_0_0_1px_var(--line)]"
      style={{ width: size, height: size }}
    >
      <TeamLogo
        league={league}
        teamId={teamId}
        name={name}
        code={code}
        size={Math.round(size * 0.78)}
      />
    </span>
  )
}

export function PlayerItem({
  fav,
  data,
  section,
  open
}: {
  fav: Favourite
  data: PlayerRowData
  section: SectionData
  open: (to: NavLocation) => void
}): React.JSX.Element {
  const L = LEAGUES[section.league].name
  const teams = section.season?.teams ?? []
  const s = data.state
  const teamId = data.team
  const team = teams.find((t) => t.id === teamId)
  const code = team?.code ?? ''
  const game =
    s.kind === 'played' || s.kind === 'dnp' || s.kind === 'pending' || s.kind === 'nobox'
      ? s.game
      : null
  const base = { league: section.league, team: null, player: null } as const
  const openPage = (): void =>
    open({
      ...base,
      screen: 'player',
      player: { id: fav.id, position: null },
      season: section.season?.season
    })
  const badge = teamId ? (
    <LogoDisc
      league={section.league}
      teamId={teamId}
      name={team?.name ?? code}
      code={code}
      size={22}
    />
  ) : undefined
  if (s.kind === 'nogame' || s.kind === 'pending' || s.kind === 'nobox') {
    return (
      <Chip
        kind="player"
        id={fav.id}
        name={fav.name}
        picture={
          <PlayerHeadshot league={section.league} playerId={fav.id} name={fav.name} size={24} />
        }
        state={s.kind === 'pending' ? PENDING : s.kind === 'nobox' ? NO_BOX : 'No game'}
        title={s.kind === 'pending' ? PENDING_TITLE : s.kind === 'nobox' ? NO_BOX_TITLE : undefined}
        league={section.league}
        gameId={game?.id}
        onOpen={openPage}
        onOpenGame={
          game
            ? () =>
                open({ ...base, screen: 'games', game: game.id, season: section.season?.season })
            : undefined
        }
      />
    )
  }
  const picture = (
    <PlayerHeadshot
      league={section.league}
      playerId={fav.id}
      name={fav.name}
      size={44}
      badge={badge}
    />
  )
  const gameChip = game ? (
    <GameChip
      words={gameWords(game, teamId)}
      link={{ kind: 'game', id: game.id, league: section.league }}
      onOpen={() =>
        open({ ...base, screen: 'games', game: game.id, season: section.season?.season })
      }
    />
  ) : null
  const sub = team ? `${team.name}${code && code !== team.name ? ` · ${code}` : ''}` : code
  if (s.kind === 'dnp') {
    return (
      <Card
        kind="player"
        id={fav.id}
        name={fav.name}
        picture={picture}
        sub={sub}
        game={gameChip}
        state="Did not play"
        cells={null}
        foot={s.reason}
        league={section.league}
        onOpen={openPage}
      />
    )
  }
  if (s.kind !== 'played') return <></>
  const so = seasonSoFar(data.lines, s.line)
  const v = s.line.values
  const minutes = v.min ?? null
  return (
    <Card
      kind="player"
      id={fav.id}
      name={fav.name}
      picture={picture}
      sub={sub}
      game={gameChip}
      state={minutes !== null ? `Played · ${Math.round(minutes)} min` : 'Played'}
      league={section.league}
      onOpen={openPage}
      cells={
        <div
          className="grid gap-[3px] px-2.5 pt-2 pb-2.5"
          style={{
            gridTemplateColumns: `repeat(${PLAYER_COUNTS.length + PLAYER_PAIRS.length + 1}, minmax(0, 1fr))`
          }}
        >
          {PLAYER_COUNTS.map((id) => (
            <Cell
              key={id}
              id={id}
              label={LABELS[id]}
              value={v[id] ?? null}
              known={section.known.has(id)}
              league={L}
              tint={
                PLAIN.has(id)
                  ? plainTint(so.map((l) => l.values[id] ?? null))
                  : tintOf(
                      v[id] ?? null,
                      so.map((l) => l.values[id] ?? null),
                      LOWER.has(id) ? 'lower' : 'higher'
                    )
              }
            />
          ))}
          {PLAYER_PAIRS.map(([label, m, a]) => (
            <PairCell
              key={label}
              label={label}
              made={v[m] ?? null}
              attempts={v[a] ?? null}
              minimum={SHOT_MINIMUM[a]}
              known={section.known.has(m) && section.known.has(a)}
              league={L}
              tint={shotTint(
                v[m] ?? null,
                v[a] ?? null,
                so.map((l) => ({ made: l.values[m] ?? null, attempts: l.values[a] ?? null })),
                SHOT_MINIMUM[a]
              )}
            />
          ))}
          <Cell
            id="plus_minus"
            label="+/−"
            value={v.plus_minus ?? null}
            known={section.known.has('plus_minus')}
            league={L}
            tint={plainTint(so.map((l) => l.values.plus_minus ?? null))}
          />
        </div>
      }
    />
  )
}

export function TeamItem({
  fav,
  section,
  day,
  scorers,
  open
}: {
  fav: Favourite
  section: SectionData
  day: string
  scorers: ReturnType<typeof useTopScorers>
  open: (to: NavLocation) => void
}): React.JSX.Element {
  const L = LEAGUES[section.league].name
  const game = teamGameOn(fav.id, day, section.games)
  const lines = section.teams.get(fav.id) ?? []
  const line = game ? lines.find((l) => l.game === game.id) : undefined
  const team = section.season?.teams.find((t) => t.id === fav.id)
  const base = { league: section.league, team: null, player: null } as const
  const openPage = (): void =>
    open({ ...base, screen: 'team', team: fav.id, season: section.season?.season })
  if (!game || !line) {
    return (
      <Chip
        kind="team"
        id={fav.id}
        name={fav.name}
        picture={
          <LogoDisc
            league={section.league}
            teamId={fav.id}
            name={fav.name}
            code={team?.code ?? null}
            size={24}
          />
        }
        state={game ? (game.played ? NO_BOX : PENDING) : 'No game'}
        title={game ? (game.played ? NO_BOX_TITLE : PENDING_TITLE) : undefined}
        league={section.league}
        gameId={game?.id}
        onOpen={openPage}
        onOpenGame={
          game
            ? () =>
                open({ ...base, screen: 'games', game: game.id, season: section.season?.season })
            : undefined
        }
      />
    )
  }
  const so = seasonSoFar(lines, line)
  const v = line.values
  const count = (id: string, label: string): React.JSX.Element => (
    <Cell
      key={id}
      id={id}
      label={label}
      value={v[id] ?? null}
      known={section.known.has(id)}
      league={L}
      tint={tintOf(
        v[id] ?? null,
        so.map((l) => l.values[id] ?? null),
        LOWER.has(id) ? 'lower' : 'higher'
      )}
    />
  )
  const pct = (label: string, m: string, a: string): React.JSX.Element => {
    const t = shotTint(
      v[m] ?? null,
      v[a] ?? null,
      so.map((l) => ({ made: l.values[m] ?? null, attempts: l.values[a] ?? null })),
      SHOT_MINIMUM[a]
    )
    const made = v[m] ?? null
    const att = v[a] ?? null
    return (
      <StatCell
        key={label}
        label={label}
        heat={t.heat}
        title={
          made !== null && att
            ? `${label} ${made}–${att}${t.place ? ` · ${t.place}` : ''}`
            : 'Not recorded for this game'
        }
        text={made !== null && att ? `${((100 * made) / att).toFixed(1)}` : ''}
      />
    )
  }
  const top = topScorer(scorers, game, fav.id)
  return (
    <Card
      kind="team"
      id={fav.id}
      name={fav.name}
      league={section.league}
      onOpen={openPage}
      picture={
        <span className="flex size-11 flex-none items-center justify-center rounded-[10px] bg-white p-[5px] shadow-[0_0_0_1px_var(--line)]">
          <TeamLogo
            league={section.league}
            teamId={fav.id}
            name={fav.name}
            code={team?.code ?? null}
            size={34}
          />
        </span>
      }
      sub={`${recordAfter(fav.id, game, section.games)} after this game`}
      game={
        <GameChip
          words={gameWords(game, fav.id)}
          link={{ kind: 'game', id: game.id, league: section.league }}
          onOpen={() =>
            open({ ...base, screen: 'games', game: game.id, season: section.season?.season })
          }
        />
      }
      state={top ? `Top scorer: ${top.name}, ${top.pts}` : ''}
      cells={
        <div className="grid grid-cols-8 gap-[3px] px-2.5 pt-2 pb-2.5">
          {count('team_pts', 'PTS')}
          {count('opp_pts', 'OPP')}
          {count('team_point_diff', '+/−')}
          {pct('FG%', 'team_fgm', 'team_fga')}
          {pct('3P%', 'team_fg3m', 'team_fg3a')}
          {count('team_reb', 'REB')}
          {count('team_ast', 'AST')}
          {count('team_tov', 'TOV')}
        </div>
      }
    />
  )
}

/** A section's mark: the league's logo on a small tile, or its name where it has none. */
function SectionMark({ league }: { league: LeagueId }): React.JSX.Element {
  return (
    <span className="flex size-7 flex-none items-center justify-center rounded-[6px] bg-panel-2">
      <LeagueMark
        league={league}
        name={LEAGUES[league].name}
        size={22}
        fallback={
          <span className="text-[7px] font-bold text-fg-2">{LEAGUES[league].name.slice(0, 4)}</span>
        }
      />
    </span>
  )
}

function Section({
  league,
  favourites,
  downloaded,
  first,
  day,
  onDays,
  open,
  onOpenData
}: {
  league: LeagueId
  favourites: Favourite[]
  downloaded: boolean
  first: boolean
  day: string | null
  onDays: (league: LeagueId, days: string[] | null) => void
  open: (to: NavLocation) => void
  onOpenData: (league: LeagueId) => void
}): React.JSX.Element {
  const section = useFavouritesSection(league, favourites, downloaded, 0)
  const teamIds = useMemo(
    () => favourites.filter((f) => f.kind === 'team').map((f) => f.id),
    [favourites]
  )
  const scorers = useTopScorers(section, teamIds, day)
  // The games the favourite players did not play on the day, for their listings' reasons.
  const dnp = useMemo(() => {
    if (section.status !== 'ready' || day === null) return []
    return favourites.flatMap((f) => {
      if (f.kind !== 'player') return []
      const st = playerState(section.players.get(f.id) ?? [], day, section.games)
      return st.kind === 'dnp' ? [{ game: st.game.id, player: f.id }] : []
    })
  }, [section, day, favourites])
  const listings = useGameListings(section, dnp)
  useEffect(() => {
    if (!downloaded) onDays(league, [])
    else if (section.status !== 'loading') onDays(league, section.days)
  }, [downloaded, section.status, section.days, league, onDays])
  const L = LEAGUES[league].name
  const title = (note: React.ReactNode): React.JSX.Element => (
    <div className="flex items-center gap-2.5 border-b border-line pb-2">
      <SectionMark league={league} />
      {/* Each section in its own league's face, whatever league is on screen (D58). */}
      <h2 data-lg-face={league} className="lg-display m-0 text-[19px] leading-none">
        {L}
      </h2>
      {section.season && (
        <span className="text-[12px] text-fg-3">
          {sectionSeason(section.league, section.season.season)}
        </span>
      )}
      {first && <span className="text-[11px] text-fg-3">· on screen</span>}
      {note}
    </div>
  )
  if (!downloaded) {
    return (
      <section aria-label={L} data-league={league} className="flex flex-col gap-3">
        {title(
          <span className="text-[12px] text-fg-3">
            Not downloaded · listed by the names they were starred under
          </span>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {favourites.map((f) => (
            <Chip
              key={`${f.kind}:${f.id}`}
              kind={f.kind}
              id={f.id}
              name={f.name}
              picture={<span className="size-6 rounded-full bg-panel-2" />}
              state={null}
            />
          ))}
          <button
            type="button"
            onClick={() => onOpenData(league)}
            className="h-[34px] cursor-pointer rounded-[var(--lg-pill)] border border-line px-3.5 text-[12.5px] font-semibold text-[var(--lg-second-ink)] hover:bg-hover"
          >
            Turn it on in the Data panel
          </button>
        </div>
      </section>
    )
  }
  if (section.status === 'loading') {
    return (
      <section aria-label={L} data-league={league} className="flex flex-col gap-3">
        {title(null)}
        <div className="text-[12.5px] text-fg-3" data-loading="">
          Loading the {L}…
        </div>
      </section>
    )
  }
  if (section.status === 'error') {
    return (
      <section aria-label={L} data-league={league} className="flex flex-col gap-3">
        {title(null)}
        <div className="text-[12.5px] text-bad">{section.error}</div>
      </section>
    )
  }
  if (day === null) {
    return (
      <section
        aria-label={L}
        data-league={league}
        data-ms={section.ms ?? ''}
        className="flex flex-col gap-3"
      >
        {title(null)}
      </section>
    )
  }
  const players = favourites.filter((f) => f.kind === 'player')
  const teams = favourites.filter((f) => f.kind === 'team')
  const playerRows: Ordered<PlayerRowData>[] = []
  let absent = 0
  for (const f of players) {
    const lines = section.players.get(f.id) ?? []
    const state = playerState(lines, day, section.games)
    if (state.kind === 'absent') {
      absent++
      continue
    }
    const team = state.kind === 'played' ? state.line.team : state.team
    // The injury report's reason for a game not played, where it lists the player.
    const shown =
      state.kind === 'dnp'
        ? {
            ...state,
            reason: listingWords(listings.get(`${state.game.id}:${f.id}`) ?? null) ?? state.reason
          }
        : state
    playerRows.push({ favourite: f, state: shown, row: { state: shown, lines, team } })
  }
  const teamRows: Ordered<null>[] = teams.map((f) => {
    const g = teamGameOn(f.id, day, section.games)
    return {
      favourite: f,
      state: { kind: g ? (g.played ? 'played' : 'pending') : 'nogame' },
      row: null
    }
  })
  const through = throughNote(L, section.through, day, fullDay)
  const foot = section.season ? absentNote(absent, section.league, section.season.season) : null
  // Played and did not play are cards; no game and not loaded yet are chips, after them.
  const cardKind = (k: string): boolean => k === 'played' || k === 'dnp'
  const orderedPlayers = orderRows(playerRows)
  const orderedTeams = orderRows(teamRows)
  const items = (filter: (k: string) => boolean): React.JSX.Element[] => [
    ...orderedPlayers
      .filter((r) => filter(r.state.kind))
      .map((r) => (
        <PlayerItem
          key={`p:${r.favourite.id}`}
          fav={r.favourite}
          data={r.row}
          section={section}
          open={open}
        />
      )),
    ...orderedTeams
      .filter((r) => {
        const g = teamGameOn(r.favourite.id, day, section.games)
        const lineThere =
          g && (section.teams.get(r.favourite.id) ?? []).some((l) => l.game === g.id)
        return filter(lineThere ? 'played' : 'nogame')
      })
      .map((r) => (
        <TeamItem
          key={`t:${r.favourite.id}`}
          fav={r.favourite}
          section={section}
          day={day}
          scorers={scorers}
          open={open}
        />
      ))
  ]
  const cards = items(cardKind)
  const chips = items((k) => !cardKind(k))
  return (
    <section
      aria-label={L}
      data-league={league}
      data-ms={section.ms ?? ''}
      className="flex flex-col gap-3"
    >
      {title(
        through ? (
          <span className="ml-auto text-[12px] text-warn" data-through="">
            {through}
          </span>
        ) : null
      )}
      {cards.length > 0 && (
        <div
          role="table"
          aria-label={`${L} favourites with a game`}
          className="grid grid-cols-[repeat(auto-fill,minmax(min(540px,100%),1fr))] items-start gap-3"
        >
          {cards}
        </div>
      )}
      {chips.length > 0 && (
        <div
          role="table"
          aria-label={`${L} favourites without a game`}
          className="flex flex-wrap gap-2"
        >
          {chips}
        </div>
      )}
      {foot && (
        <div className="text-[12px] text-fg-3" data-absent="">
          {foot}
        </div>
      )}
    </section>
  )
}

/**
 * The Favourites page (D50, Plan T1601.4): one day, a section a league that has favourites, the league
 * on screen first, each section read on its own. Opened from the nav; the app still opens on
 * Leaderboards.
 */
export function StatsFavourites({
  league,
  through,
  onOpenPage,
  onOpenData
}: {
  league: LeagueId
  /** Through when the league on screen's data runs, for the line under the title. */
  through: string | null
  onOpenPage?: (to: NavLocation) => void
  onOpenData: (league: LeagueId) => void
}): React.JSX.Element {
  const { all, ready } = useFavourites()
  const downloads = useLeagueDownloads()
  const store = useContext(SessionContext)
  // The page's day is the app's, not a league's: kept above the shell, so Back finds it.
  const [chosen, setChosenState] = useState<string | null>(store?.favouritesDay ?? null)
  const setChosen = (d: string | null): void => {
    keepFavouritesDay(store, d)
    setChosenState(d)
  }
  const [days, setDays] = useState<Partial<Record<LeagueId, string[] | null>>>({})
  const onDays = useMemo(
    () => (l: LeagueId, d: string[] | null) =>
      setDays((was) => (JSON.stringify(was[l]) === JSON.stringify(d) ? was : { ...was, [l]: d })),
    []
  )
  const sections = pageLeagues(
    league,
    LEAGUE_IDS,
    all,
    (l) => downloads?.leagues.find((d) => d.league === l)?.hasFile ?? true
  )
  const leagues = sections.map((x) => x.league)
  const sectionDays = leagues.map((l) => days[l] ?? []).filter((d) => d.length)
  const every = allDays(sectionDays)
  const day = pageDay(chosen, sectionDays)
  const loaded = leagues.every((l) => days[l] !== undefined)
  const open = (to: NavLocation): void => onOpenPage?.(to)

  const star = (size: number, filled: boolean): React.JSX.Element => (
    <Star
      aria-hidden
      className="text-fav"
      style={{ width: size, height: size }}
      fill={filled ? 'currentColor' : 'none'}
      strokeWidth={filled ? 0 : 1.8}
    />
  )
  if (ready && leagues.length === 0) {
    const go = (screen: 'home' | 'player'): void =>
      open({ league, screen, team: null, player: null })
    return (
      <div className="flex flex-col items-center gap-4 px-8 pt-24 pb-8 text-center" data-empty="">
        <span className="flex size-24 items-center justify-center rounded-full bg-[color-mix(in_oklab,var(--fav)_14%,var(--panel-2))]">
          {star(44, false)}
        </span>
        <h1 className="lg-display m-0 text-[calc(var(--lg-page-h1)*0.6)] leading-none">
          No favourites yet
        </h1>
        <p className="m-0 max-w-[420px] text-[13.5px] text-fg-2">
          Star a player or a team, on their page or a leaderboard, to keep them here.
        </p>
        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => go('home')}
            className="lg-skew h-9 cursor-pointer rounded-[var(--lg-pill)] bg-[var(--lg-accent)] px-4 text-[13px] font-bold text-[var(--lg-on-accent)] hover:opacity-90"
          >
            <span className="lg-unskew inline-block">Open the leaderboards</span>
          </button>
          <button
            type="button"
            onClick={() => go('player')}
            className="h-9 cursor-pointer rounded-[var(--lg-pill)] border border-line bg-panel px-4 text-[13px] font-semibold text-fg hover:bg-hover"
          >
            Find a player
          </button>
        </div>
      </div>
    )
  }
  const stepClass =
    'flex size-8 cursor-pointer items-center justify-center rounded-full bg-panel-2 text-fg-2 hover:bg-hover hover:text-fg disabled:cursor-default disabled:opacity-40 disabled:hover:bg-panel-2'
  return (
    <div className="flex flex-col gap-6 px-6 pt-[18px] pb-8">
      <header className="relative flex items-center justify-between gap-6 overflow-hidden rounded-[var(--lg-radius)] border border-line bg-panel px-5 py-4">
        {/* The favourites' glow: their gold, faint, behind the star. */}
        <span
          aria-hidden
          className="pointer-events-none absolute -top-16 -left-10 size-48 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--fav)_22%,transparent),transparent_70%)]"
        />
        <div className="relative flex items-center gap-3.5">
          <span className="flex size-11 flex-none items-center justify-center rounded-full bg-[color-mix(in_oklab,var(--fav)_16%,var(--panel-2))]">
            {star(22, true)}
          </span>
          <div className="flex flex-col gap-1">
            <h1 className="lg-display m-0 text-[calc(var(--lg-page-h1)*0.7)] leading-none">
              Favourites
            </h1>
            <div className="text-[13px] text-fg-2" data-day={day ?? ''}>
              {pageSubtitle(day, through, loaded, fullDay)}
            </div>
          </div>
        </div>
        <div className="relative flex items-center gap-1.5">
          <button
            type="button"
            className={stepClass}
            title="The day before with a favourite’s game"
            aria-label="The day before with a favourite’s game"
            disabled={stepFavouriteDay(every, day, -1) === null}
            onClick={() => setChosen(stepFavouriteDay(every, day, -1))}
          >
            <ChevronLeft className="size-4" />
          </button>
          <StatsSelect
            title="Day"
            value={day ?? ''}
            options={(every.length ? every : day ? [day] : []).map((d) => ({
              value: d,
              label: fullDay(d)
            }))}
            onChange={(d) => setChosen(d || null)}
            className="w-[170px]"
          />
          <button
            type="button"
            className={stepClass}
            title="The day after with a favourite’s game"
            aria-label="The day after with a favourite’s game"
            disabled={stepFavouriteDay(every, day, 1) === null}
            onClick={() => setChosen(stepFavouriteDay(every, day, 1))}
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </header>
      {loaded && every.length === 0 && sections.some((x) => x.downloaded) && (
        <div className="py-6 text-center text-[13px] text-fg-3" data-empty="">
          No favourite has a game on any day loaded.
        </div>
      )}
      {leagues.map((l, i) => (
        <Section
          key={l}
          league={l}
          favourites={all[l] ?? []}
          downloaded={sections[i].downloaded}
          first={i === 0 && l === league}
          day={day}
          onDays={onDays}
          open={open}
          onOpenData={onOpenData}
        />
      ))}
      {every.length > 0 && (
        <p className="m-0 max-w-[880px] text-[12px] leading-relaxed text-fg-3">
          Each figure is tinted against the player’s or the team’s own games this season, that game
          included: green above their usual, red below. Minutes and +/− are shown plain. Players
          first, then teams; played, then did not play, then no game, each in the order starred.
        </p>
      )}
    </div>
  )
}

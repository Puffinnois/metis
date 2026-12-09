import { GroupReasons } from '@/components/stats/StatLines'
import { GameFlowChart } from '@/components/stats/GameFlowChart'
import { PlayerHeadshot } from '@/components/pictures/PlayerHeadshot'
import { TeamLogo } from '@/components/pictures/TeamLogo'
import { RowLogo } from '@/components/stats/RowLogo'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { CheckToggle, StatsSelect } from '@/components/stats/controls'
import { FavouriteMark, FavouriteName } from '@/components/stats/FavouriteStar'
import { Loading, MiniTable, NavButton, SectionHead, TABLE_SCROLL } from '@/components/stats/parts'
import { useNoteContext } from '@/lib/dev/noteContext'
import { useAppearance } from '@/lib/appearance'
import { gameSideThemes, pairOf, type GameSideThemes } from '@/lib/stats/gameTheme'
import { teamTheme } from '@/lib/teamTheme'
import { resolveAppearance } from '@shared/appearance'
import { fitOnGrounds, fitTeamVars, usePageGrounds } from '@/lib/pageGrounds'
import { usePageTitle } from '@/lib/pageTitle'
import {
  BOX_HEAD,
  boxQueries,
  boxSides,
  compareReasons,
  compareRows,
  defaultDay,
  eloView,
  gameDays,
  gameHeader,
  noBoxNote,
  periodTable,
  favouriteGameTeams,
  favouriteRail,
  playerTeamQueries,
  railGames,
  stepDay,
  type BoxSide,
  type GameHeader,
  type GamesState,
  type HeaderSide,
  type RailGame
} from '@/lib/stats/games'
import {
  gamePairSides,
  GAME_PAIR_HEAD,
  GAME_PAIR_LIMIT,
  gamePairCount,
  type GamePairSide
} from '@/lib/stats/matchups'
import {
  careerRows,
  coverageText,
  OFFICIAL_HEAD,
  OFFICIAL_MEASURES,
  OFFICIAL_NOTES,
  seasonRows,
  type OfficialRow
} from '@/lib/stats/officials'
import {
  fullDay,
  moveToSeason,
  queryScope,
  seasonOf,
  seasonTypes,
  shortDay,
  typeLabel,
  type StatsScope
} from '@/lib/stats/scope'
import {
  useGameDetail,
  useGameMatchups,
  useOfficialCareer,
  useOfficialsSeason,
  useSeasonGames,
  useStatsQueries,
  type StatsData
} from '@/lib/stats/useStats'
import {
  favouriteEdge,
  favouritesEmpty,
  gameHasFavourite,
  useFavourites
} from '@/lib/stats/favourites'
import { cn } from '@/lib/utils'
import { currentLeague, inLeague, seasonLabel, useLeague } from '@/lib/stats/league'
import { linkRest, useLinkRest } from '@/lib/linkRest'
import { PickButton } from '@/components/stats/Tray'
import type { GameType, StatsGame, StatsTeam } from '@shared/stats/types'

/** A day's games on a date rail, and a game: its header, scores by period, comparison and box score. */
export function StatsGames({
  data,
  scope,
  onScope,
  state,
  onState,
  onOpenTeam,
  onOpenPlayer
}: {
  data: StatsData
  scope: StatsScope
  onScope: (scope: StatsScope) => void
  state: GamesState
  onState: (state: GamesState) => void
  onOpenTeam: (team: string) => void
  onOpenPlayer: (id: string) => void
}): React.JSX.Element {
  const { value: games, error } = useSeasonGames(scope.season, data.version)
  const through = data.status?.through?.date ?? null
  const named = games?.find((g) => g.id === state.game) ?? null
  const days = useMemo(() => (games ? gameDays(games) : []), [games])
  const date =
    state.date !== null && days.includes(state.date)
      ? state.date
      : (named?.date ?? (games ? defaultDay(games) : null))
  // Every change keeps the favourites filter, the screen's own.
  const put = (next: GamesState): void => onState({ ...next, favourites: state.favourites })
  const favouritesOn = state.favourites === true
  const favourites = useFavourites()
  // The favourites filter (T1601.3): a favourite team's games, and the games of the team each
  // favourite player is on (their latest game's team in scope, as the engine names it).
  const playerTeamsQueries = useMemo(() => {
    const qs = favouritesOn
      ? playerTeamQueries(favourites.players, queryScope(scope, 'player'))
      : []
    return qs.length ? new Map(qs.map((q, i) => [`batch-${i}`, q])) : null
  }, [favouritesOn, favourites.players, scope])
  const playerTeams = useStatsQueries(playerTeamsQueries, data.version).results
  const keptTeams = useMemo(
    () =>
      favouriteGameTeams(
        favourites.teams,
        [...(playerTeams?.values() ?? [])].flatMap((r) => r.rows.map((row) => row.team)),
        seasonOf(data.seasons, scope.season)?.teams ?? []
      ),
    [favourites.teams, playerTeams, data.seasons, scope.season]
  )
  const day = games ? railGames(games, date, through) : []
  // Each card's edge in its home team's colour, fitted to the page (T1907, the Games board).
  const { stored, system } = useAppearance()
  const applied = resolveAppearance(stored, system)
  const grounds = usePageGrounds()
  const homeAccent = useMemo(() => {
    const league = currentLeague().id
    return new Map(
      (seasonOf(data.seasons, scope.season)?.teams ?? []).map((t) => [
        t.id,
        fitOnGrounds(
          teamTheme(pairOf(t), league, applied.theme, applied.intensity).vars['--team'],
          grounds,
          applied.theme === 'dark'
        )
      ])
    )
  }, [data.seasons, scope.season, applied.theme, applied.intensity, grounds])
  const rail = favouritesOn ? favouriteRail(day, keptTeams) : day
  const game: StatsGame | null =
    named && named.date === date && rail.some((r) => r.id === named.id)
      ? named
      : (games?.find((g) => g.id === rail[0]?.id && g.date === date) ?? null)
  // The history's trail and list name the page by the game (T1914).
  usePageTitle(
    game ? `game:${game.id}` : null,
    game ? `${game.away.code} @ ${game.home.code}` : null
  )
  useNoteContext(
    'game',
    game ? { label: `${game.away.code} @ ${game.home.code}`, data: { id: game.id } } : null
  )

  const goDay = (d: string | null): void => {
    if (d !== null) put({ date: d, game: null })
  }
  const officialsOn = state.officials === true && !state.official
  const gameTypes = queryScope(scope, 'player').gameTypes ?? ['regular']
  return (
    <div className="flex min-h-0 flex-1">
      <aside
        aria-label="Games"
        className="flex min-h-0 w-[240px] shrink-0 flex-col border-r border-line"
      >
        <div className="flex shrink-0 flex-col gap-[9px] border-b border-line px-3.5 pt-3 pb-2.5">
          <StatsSelect
            title="Season"
            value={scope.season}
            options={data.seasons.map((s) => ({ value: s.season, label: seasonLabel(s.season) }))}
            onChange={(s) => {
              onScope(moveToSeason(scope, s, data.seasons))
              put({ date: null, game: null })
            }}
            className="w-full"
          />
          <div className="flex items-center gap-1.5">
            <NavButton
              title="The day before"
              disabled={stepDay(days, date, -1) === null}
              onClick={() => goDay(stepDay(days, date, -1))}
            >
              <ChevronLeft className="size-3.5" />
            </NavButton>
            <StatsSelect
              title="Day"
              value={date ?? ''}
              options={days.map((d) => ({ value: d, label: shortDay(d) }))}
              onChange={goDay}
              className="min-w-0 flex-1"
            />
            <NavButton
              title="The day after"
              disabled={stepDay(days, date, 1) === null}
              onClick={() => goDay(stepDay(days, date, 1))}
            >
              <ChevronRight className="size-3.5" />
            </NavButton>
          </div>
          <span className="font-mono text-[11px] leading-none text-fg-3">
            {rail.length} {rail.length === 1 ? 'GAME' : 'GAMES'}
            {date ? ` · ${fullDay(date).toUpperCase()}` : ''}
          </span>
          <CheckToggle
            on={favouritesOn}
            onChange={(on) => onState({ ...state, date, favourites: on })}
            title="Only the games of your favourite teams, and of your favourite players' teams"
          >
            Favourites
          </CheckToggle>
          <button
            type="button"
            aria-pressed={officialsOn}
            onClick={() => put({ date, game: state.game, officials: !officialsOn, official: null })}
            className={cn(
              'cursor-pointer self-start text-[12px] font-medium hover:text-cobalt',
              officialsOn ? 'text-cobalt' : 'text-fg-2'
            )}
          >
            Officials of {seasonLabel(scope.season)}
          </button>
        </div>
        <div
          role="list"
          aria-label="The day’s games"
          className="min-h-0 flex-1 overflow-auto [scrollbar-width:thin]"
        >
          {rail.map((r) => (
            <RailItem
              key={r.id}
              game={r}
              homeEdge={r.homeId === null ? null : (homeAccent.get(r.homeId) ?? null)}
              on={r.id === game?.id}
              onClick={() => put({ date, game: r.id })}
            />
          ))}
        </div>
      </aside>
      <div className="min-w-0 flex-1 overflow-auto [scrollbar-width:thin]">
        {state.official ? (
          <OfficialCareer
            key={state.official}
            official={state.official}
            data={data}
            gameTypes={gameTypes}
            typesLabel={typeLabel(scope.seasonType)}
            onBack={() => onState({ ...state, official: null })}
            backLabel={state.officials ? 'Officials' : 'The game'}
          />
        ) : state.officials ? (
          <OfficialsSeason
            data={data}
            scope={scope}
            onScope={onScope}
            gameTypes={gameTypes}
            onOpen={(id) => onState({ ...state, official: id })}
          />
        ) : error || !games ? (
          <Loading error={error} />
        ) : favouritesOn && !game ? (
          <div className="py-20 text-center text-[13px] text-fg-3" data-empty="favourites">
            {favouritesEmpty(
              currentLeague().name,
              'game',
              favourites.players.size + favourites.teams.size,
              favourites.players.size + favourites.teams.size
            )}
          </div>
        ) : !game ? (
          <div className="py-20 text-center text-[13px] text-fg-3">
            No games on the schedule for {seasonLabel(scope.season)}.
          </div>
        ) : (
          <GameBody
            key={game.id}
            game={game}
            games={games}
            data={data}
            through={through}
            onOpenTeam={onOpenTeam}
            onOpenPlayer={onOpenPlayer}
            onOpenOfficial={(id) => put({ date, game: game.id, official: id })}
          />
        )}
      </div>
    </div>
  )
}

function RailItem({
  game: g,
  homeEdge,
  on,
  onClick
}: {
  game: RailGame
  /** The home team's colour, for the card's edge where it is not a favourite's. */
  homeEdge: string | null
  on: boolean
  onClick: () => void
}): React.JSX.Element {
  const { teams } = useFavourites()
  const league = currentLeague().id
  const rest = useLinkRest({ kind: 'game', id: g.id, league })
  const favourite = gameHasFavourite(
    teams,
    [g.awayId, g.homeId].filter((t) => t !== null)
  )
  const line = (
    team: string,
    id: string | null,
    score: string,
    won: boolean,
    lost: boolean
  ): React.JSX.Element => (
    <span
      className={cn(
        'flex items-center justify-between gap-2 font-mono text-[12.5px] leading-none tabular-nums',
        won && 'font-semibold',
        lost && 'text-fg-2'
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <RowLogo league={league} teamId={id} name={team} code={team} />
        <FavouriteName kind="team" id={id}>
          {team}
        </FavouriteName>
      </span>
      <span>{score}</span>
    </span>
  )
  // The item holds the button, so a screen reader hears a button in the list of the day's games.
  return (
    <div role="listitem">
      <button
        type="button"
        aria-current={on ? 'true' : undefined}
        {...rest}
        onClick={onClick}
        // A favourite's card keeps its gold edge (T1601.2); any other takes its home team's colour.
        style={favourite || !homeEdge ? undefined : { boxShadow: `inset 2px 0 0 ${homeEdge}` }}
        data-edge={favourite ? 'favourite' : homeEdge ? 'home' : undefined}
        className={cn(
          'flex w-full cursor-pointer flex-col gap-[5px] border-b border-line-2 py-[9px] pr-3.5 pl-4 text-left',
          favouriteEdge(favourite),
          on ? 'bg-sel' : 'hover:bg-hover'
        )}
      >
        {line(g.away, g.awayId, g.awayScore, g.awayWon, g.played && !g.awayWon)}
        {line(g.home, g.homeId, g.homeScore, g.homeWon, g.played && !g.homeWon)}
        {(g.tag || g.note) && (
          <span className="font-mono text-[10.5px] leading-none text-fg-3">
            {[g.tag, g.note].filter(Boolean).join(' · ')}
          </span>
        )}
      </button>
    </div>
  )
}

function GameBody({
  game,
  games,
  data,
  through,
  onOpenTeam,
  onOpenPlayer,
  onOpenOfficial
}: {
  game: StatsGame
  games: StatsGame[]
  data: StatsData
  through: string | null
  onOpenTeam: (team: string) => void
  onOpenPlayer: (id: string) => void
  onOpenOfficial: (id: string) => void
}): React.JSX.Element {
  const favourites = useFavourites()
  const { value: detail } = useGameDetail(game.id, data.version)
  const queries = useMemo(() => (game.hasBox ? boxQueries(game) : null), [game])
  const { results, error } = useStatsQueries(queries, data.version)
  const header = gameHeader(game, games, detail, through)
  const periods = periodTable(game, detail)
  const elo = eloView(game, detail)
  const players = results?.get('players')
  const teams = results?.get('teams')
  const sides = players && teams ? boxSides(game, players, teams, data.byId) : null
  const compare = teams ? compareRows(game, teams, data.byId) : []
  const teamsReasons = compareReasons(compare)
  const { stored, system } = useAppearance()
  const applied = resolveAppearance(stored, system)
  const seasonTeams = seasonOf(data.seasons, game.season)?.teams ?? []
  const teamOf = (id: string | null): StatsTeam | undefined =>
    id === null ? undefined : seasonTeams.find((t) => t.id === id)
  const grounds = usePageGrounds()
  const drawn = gameSideThemes(
    { code: game.home.code, colours: pairOf(teamOf(game.home.id)) },
    { code: game.away.code, colours: pairOf(teamOf(game.away.id)) },
    currentLeague().id,
    applied.theme,
    applied.intensity
  )
  // The accents are fitted to the neutral page; a league's tint under them is measured here (T1907).
  const themes: GameSideThemes = {
    ...drawn,
    home: fitTeamVars(drawn.home, grounds, applied.theme === 'dark'),
    away: fitTeamVars(drawn.away, grounds, applied.theme === 'dark'),
    shared: fitTeamVars(drawn.shared, grounds, applied.theme === 'dark')
  }
  // `boxSides` gives the away side first, the home side second: colours by place, not by id, so a
  // side without an id or two equal ids still get one colour each.
  const sideVars = (i: number): Record<string, string> => (i === 1 ? themes.home : themes.away)
  return (
    <div
      className="flex flex-col gap-[22px] px-8 pt-[22px] pb-8"
      style={themes.shared as React.CSSProperties}
    >
      <Header
        view={header}
        themes={themes}
        // Known only from the Elo row: until it loads, or for a game without one, unknown.
        neutral={detail?.elo ? detail.elo.neutral : null}
        onOpenTeam={onOpenTeam}
      />
      {detail && game.played && (
        <p className="m-0 text-[12px] text-fg-3" aria-label="Officials">
          {detail.officials.length > 0 ? (
            <>
              Officials:{' '}
              {detail.officials.map((o, i) => (
                <span key={o.id}>
                  {i > 0 && ', '}
                  <button
                    type="button"
                    title={`Open ${o.name}’s seasons`}
                    onClick={() => onOpenOfficial(o.id)}
                    className="cursor-pointer hover:text-cobalt"
                  >
                    {o.name}
                  </button>
                </span>
              ))}
            </>
          ) : (
            inLeague('The {league}’s file lists no officials for this game.')
          )}
        </p>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))] items-start gap-[22px]">
        {periods && (
          <section className="flex flex-col gap-2">
            <MiniTable
              label="Score by period"
              columns={`56px ${periods.head.map(() => '34px').join(' ')}`}
              head={['', ...periods.head]}
              rows={[
                { key: 'away', id: game.away.id, code: game.away.code, cells: periods.away },
                { key: 'home', id: game.home.id, code: game.home.code, cells: periods.home }
              ].map((r) => ({
                key: r.key,
                favourite: r.id !== null && favourites.isFavourite('team', r.id),
                cells: [
                  <FavouriteName key="c" kind="team" id={r.id} className="font-semibold">
                    {r.code}
                  </FavouriteName>,
                  ...r.cells.map((c, i) => (
                    <span key={i} className={cn(i === r.cells.length - 1 && 'font-semibold')}>
                      {c}
                    </span>
                  ))
                ]
              }))}
            />
          </section>
        )}
        {elo && (
          <section className="flex flex-col gap-2" aria-label="Elo">
            {elo.rows.length > 0 && (
              <MiniTable
                label="Elo"
                columns="150px 64px 64px"
                head={['Elo', game.away.code, game.home.code]}
                rows={elo.rows.map((r) => ({
                  key: r.label,
                  cells: [
                    <span key="l" className="font-sans text-[12.5px] text-fg-2">
                      {r.label}
                    </span>,
                    <span key="a">{r.away}</span>,
                    <span key="h">{r.home}</span>
                  ]
                }))}
              />
            )}
            <p className="m-0 text-[12px] text-fg-3">{elo.note}</p>
          </section>
        )}
      </div>
      {game.played && (
        <GameFlowChart
          game={game.id}
          home={game.home.code}
          away={game.away.code}
          version={data.version}
        />
      )}
      {!game.hasBox ? (
        <div className="rounded-[8px] bg-panel-2 px-4 py-3 text-[13px] text-fg-2">
          {noBoxNote(game, through)}
        </div>
      ) : !sides ? (
        <Loading error={error} />
      ) : (
        <>
          {sides.map((s, i) => (
            <Box
              key={i}
              side={s}
              season={game.season}
              seasonType={game.type}
              vars={sideVars(i)}
              onOpenPlayer={onOpenPlayer}
              onOpenTeam={onOpenTeam}
            />
          ))}
          <section className="flex max-w-[640px] flex-col gap-2 self-center" aria-label="The teams">
            <SectionHead title="The teams" />
            <MiniTable
              label="The teams"
              columns="minmax(200px,1fr) 72px 72px 150px"
              head={['', game.away.code, game.home.code, '']}
              left={[3]}
              rows={compare.map((r) => ({
                key: r.metric,
                cells: [
                  <span key="l" className="font-sans text-[12.5px] text-fg-2">
                    {r.label}
                  </span>,
                  <span key="a" className={cn(r.edge === 'away' && 'font-semibold')}>
                    {r.away}
                  </span>,
                  <span key="h" className={cn(r.edge === 'home' && 'font-semibold')}>
                    {r.home}
                  </span>,
                  <span
                    key="m"
                    title={r.missing ?? undefined}
                    className="pl-3 font-sans text-[11.5px] text-fg-3"
                  >
                    {teamsReasons.length > 0 && r.missing ? (
                      <span className="sr-only">{r.missing}</span>
                    ) : (
                      (r.missing ?? '')
                    )}
                  </span>
                ]
              }))}
            />
            <GroupReasons reasons={teamsReasons} />
          </section>
        </>
      )}
      {game.played && <GameMatchups game={game} data={data} onOpenPlayer={onOpenPlayer} />}
    </div>
  )
}

/** Who guarded whom in the game, by the side defending, from the NBA's game matchups. */
function GameMatchups({
  game,
  data,
  onOpenPlayer
}: {
  game: StatsGame
  data: StatsData
  onOpenPlayer: (id: string) => void
}): React.JSX.Element | null {
  const { value, error } = useGameMatchups(game.id, data.version)
  const [all, setAll] = useState(false)
  if (!value) return error ? <Loading error={error} /> : null
  const sides = gamePairSides(
    value.pairs,
    { id: game.away.id, code: game.away.code },
    { id: game.home.id, code: game.home.code },
    all ? null : GAME_PAIR_LIMIT
  )
  const more = sides.some((s) => s.total > GAME_PAIR_LIMIT)
  return (
    <section className="flex flex-col gap-3" aria-label="Who guarded whom">
      <SectionHead title="Who guarded whom" />
      {value.reason || value.pairs.length === 0 ? (
        <p className="m-0 text-[12.5px] text-fg-3">
          {value.reason ?? inLeague('The {league}’s file has no matchups for this game.')}
        </p>
      ) : (
        <>
          {sides.map((s) => (
            <GamePairs key={s.code} side={s} onOpenPlayer={onOpenPlayer} />
          ))}
          {more && (
            <button
              type="button"
              onClick={() => setAll(!all)}
              className="cursor-pointer self-start text-[12.5px] font-medium text-fg-2 hover:text-cobalt"
            >
              {all ? 'Show fewer' : 'Show every pair'}
            </button>
          )}
          <p className="m-0 text-[12px] text-fg-3">
            From the {currentLeague().name}’s game matchups: what the player on offense did while
            that defender was assigned, longest first. Assignment is tracked moment by moment, so
            help and switches sit in it too.
          </p>
        </>
      )}
    </section>
  )
}

function GamePairs({
  side,
  onOpenPlayer
}: {
  side: GamePairSide
  onOpenPlayer: (id: string) => void
}): React.JSX.Element {
  const league = useLeague().id
  const person = (id: string, name: string, extra: string | null): React.JSX.Element => (
    <button
      type="button"
      title={`Open ${name}’s dashboard`}
      {...linkRest({ kind: 'player', id, league })}
      onClick={() => onOpenPlayer(id)}
      className="flex min-w-0 cursor-pointer items-center gap-1.5 text-left font-sans text-[13px] font-medium hover:text-cobalt"
    >
      <FavouriteName kind="player" id={id}>
        {name}
      </FavouriteName>
      {extra && <span className="shrink-0 font-mono text-[10.5px] text-fg-3">{extra}</span>}
    </button>
  )
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline gap-2">
        <span className="text-[13.5px] leading-none font-semibold">{side.code} on defense</span>
        <span className="text-[12px] leading-none text-fg-3">
          {gamePairCount(side.rows.length, side.total)}
        </span>
      </div>
      <div className={TABLE_SCROLL}>
        <MiniTable
          label={`${side.code} on defense`}
          columns={`minmax(150px,1.3fr) minmax(150px,1.3fr) repeat(${GAME_PAIR_HEAD.length - 2}, minmax(44px,1fr))`}
          minWidth={880}
          left={[1]}
          head={GAME_PAIR_HEAD}
          rows={side.rows.map((r) => ({
            key: r.key,
            cells: [
              <span key="d">{person(r.defId, r.defName, null)}</span>,
              <span key="o">{person(r.offId, r.offName, r.offPosition)}</span>,
              ...r.cells
            ]
          }))}
        />
      </div>
    </div>
  )
}

const OFFICIAL_COLUMNS = `minmax(180px,1.6fr) ${OFFICIAL_HEAD.map(() => 'minmax(58px,1fr)').join(' ')} minmax(110px,1fr)`

/** An official table: the head's hover says what each column is. */
function OfficialTable({
  label,
  rows,
  onOpen
}: {
  label: string
  rows: OfficialRow[]
  onOpen?: (id: string) => void
}): React.JSX.Element {
  return (
    <div className={TABLE_SCROLL}>
      <MiniTable
        label={label}
        columns={OFFICIAL_COLUMNS}
        minWidth={1000}
        left={[OFFICIAL_HEAD.length + 1]}
        head={[
          '',
          ...OFFICIAL_MEASURES.map((m) => (
            <span key={m.id} title={m.title}>
              {m.short}
            </span>
          )),
          ''
        ]}
        rows={rows.map((r) => ({
          key: r.key,
          strong: r.league,
          ...(onOpen && r.id && !r.league
            ? { title: `Open ${r.name}’s seasons`, onOpen: () => onOpen(r.id as string) }
            : {}),
          cells: [
            <span key="n" className="flex min-w-0 items-center gap-2 font-sans text-[13px]">
              <span className={cn('truncate', !r.league && 'font-medium')}>{r.name}</span>
              {r.jersey && (
                <span className="shrink-0 font-mono text-[10.5px] text-fg-3">#{r.jersey}</span>
              )}
            </span>,
            ...r.cells,
            <span key="x" className="pl-2 font-sans text-[11.5px] font-normal text-fg-3">
              {r.note ?? ''}
            </span>
          ]
        }))}
      />
    </div>
  )
}

/** Every official of the season in scope, beside the league's line for the same games. */
function OfficialsSeason({
  data,
  scope,
  onScope,
  gameTypes,
  onOpen
}: {
  data: StatsData
  scope: StatsScope
  onScope: (scope: StatsScope) => void
  gameTypes: GameType[]
  onOpen: (id: string) => void
}): React.JSX.Element {
  const { value, error } = useOfficialsSeason(scope.season, gameTypes, data.version)
  const types = seasonTypes(seasonOf(data.seasons, scope.season)).filter((t) => t !== 'all-star')
  return (
    <div className="flex flex-col gap-4 px-8 pt-[22px] pb-8">
      <div className="flex items-center gap-3">
        <h1 className="m-0 text-[20px] leading-none font-semibold tracking-[-0.01em]">
          Officials of {seasonLabel(scope.season)}
        </h1>
        <StatsSelect
          title="Season type"
          value={scope.seasonType}
          options={types.map((t) => ({ value: t, label: typeLabel(t) }))}
          onChange={(t) => onScope({ ...scope, seasonType: t })}
        />
      </div>
      {!value ? (
        <Loading error={error} />
      ) : (
        <>
          <p className="m-0 text-[12.5px] text-fg-3">
            {value.reason ?? coverageText(value.coverage)}
          </p>
          {value.officials.length === 0 ? (
            <p className="m-0 text-[12.5px] text-fg-3">No officials listed in scope.</p>
          ) : (
            <OfficialTable label="Officials" rows={seasonRows(value)} onOpen={onOpen} />
          )}
          <OfficialNotes />
        </>
      )}
    </div>
  )
}

/** One official's seasons, newest first, each with the league's line below it. */
function OfficialCareer({
  official,
  data,
  gameTypes,
  typesLabel,
  onBack,
  backLabel
}: {
  official: string
  data: StatsData
  gameTypes: GameType[]
  typesLabel: string
  onBack: () => void
  backLabel: string
}): React.JSX.Element {
  const { value, error } = useOfficialCareer(official, gameTypes, data.version)
  return (
    <div className="flex flex-col gap-4 px-8 pt-[22px] pb-8">
      <button
        type="button"
        onClick={onBack}
        className="flex cursor-pointer items-center gap-1 self-start text-[12.5px] font-medium text-fg-2 hover:text-cobalt"
      >
        <ChevronLeft className="size-3.5" />
        {backLabel}
      </button>
      {!value ? (
        <Loading error={error} />
      ) : (
        <>
          <div className="flex items-baseline gap-2.5">
            <h1 className="m-0 text-[20px] leading-none font-semibold tracking-[-0.01em]">
              {value.name}
            </h1>
            {value.jersey && (
              <span className="font-mono text-[12px] text-fg-3">#{value.jersey}</span>
            )}
            <span className="text-[12px] text-fg-3">Official · {typesLabel}</span>
          </div>
          {value.seasons.length === 0 ? (
            <p className="m-0 text-[12.5px] text-fg-3">No games in these season types.</p>
          ) : (
            <OfficialTable label="Seasons" rows={careerRows(value)} />
          )}
          <OfficialNotes />
        </>
      )}
    </div>
  )
}

function OfficialNotes(): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1">
      {OFFICIAL_NOTES.map((n) => (
        <p key={n} className="m-0 text-[12px] text-fg-3">
          {n}
        </p>
      ))}
    </div>
  )
}

/** A side of the game header, in its team's colours: the tokens are set on the side itself. */
function HeaderSideCard({
  s,
  home,
  neutral,
  vars,
  onOpenTeam
}: {
  s: HeaderSide
  home: boolean
  /** A neutral site (true) or not (false); null while unknown. Only false labels home and away. */
  neutral: boolean | null
  vars: Record<string, string>
  onOpenTeam: (team: string) => void
}): React.JSX.Element {
  const league = currentLeague().id
  const rest = useLinkRest(s.id ? { kind: 'team', id: s.id, league } : null)
  // The name at 30 px where its longest word fits the room the side leaves it, smaller where not:
  // a glyph of the widest display type (the WNBA’s, tracked) takes about 1.1 em.
  const longest = Math.max(4, ...s.name.split(/\s+/).map((w) => w.length))
  const nameSize = `min(30px, calc(100cqi / ${(longest * 1.1).toFixed(1)}))`
  return (
    <div
      data-game-side={home ? 'home' : 'away'}
      style={vars as React.CSSProperties}
      className={cn(
        'game-side @container flex min-w-0 items-center gap-5 px-6 py-5',
        home && 'flex-row-reverse'
      )}
    >
      <span className="flex size-[86px] flex-none items-center justify-center rounded-full bg-white shadow-[0_2px_10px_rgb(0_0_0/0.18)]">
        <TeamLogo league={league} teamId={s.id} name={s.name} code={s.code} size={62} />
      </span>
      <span
        className={cn(
          'flex min-w-0 flex-1 flex-col gap-1.5 @container',
          home ? 'items-end' : 'items-start'
        )}
      >
        <span className="lg-display text-[13px] leading-none" data-side-label="">
          {neutral === false ? `${home ? 'Home' : 'Away'} · ${s.code}` : s.code}
        </span>
        <span
          className={cn('flex max-w-full min-w-0 items-center gap-1.5', home && 'flex-row-reverse')}
        >
          {s.id ? (
            <button
              type="button"
              title={`Open the ${s.name} dashboard`}
              {...rest}
              onClick={() => s.id && onOpenTeam(s.id)}
              className={cn(
                'lg-display line-clamp-3 min-w-0 cursor-pointer text-[30px] leading-[0.95] uppercase hover:underline',
                home ? 'text-right' : 'text-left'
              )}
              style={{ fontSize: nameSize }}
            >
              {s.name}
            </button>
          ) : (
            <span
              className="lg-display line-clamp-3 min-w-0 text-[30px] leading-[0.95] uppercase"
              style={{ fontSize: nameSize }}
            >
              {s.name}
            </span>
          )}
          <FavouriteMark kind="team" id={s.id} className="[&_svg]:size-4" />
        </span>
        {s.record && (
          // Short enough to fit the card on one line at every width and in every league's face, so
          // the fact is never cut; the title says it in full.
          <span
            className="font-mono text-[11.5px] leading-none whitespace-nowrap"
            title={`Record before this game: ${s.record}`}
            data-record
          >
            {s.record} coming in
          </span>
        )}
        {s.form.length > 0 && (
          <span className="flex gap-[3px]">
            {s.form.map((f, i) => (
              <span
                key={i}
                title={f.title}
                className={cn(
                  'flex size-[18px] items-center justify-center rounded-[4px] font-mono text-[10px] font-bold text-on-pos',
                  f.result === 'W' ? 'bg-good' : 'bg-bad'
                )}
              >
                {f.result}
              </span>
            ))}
          </span>
        )}
      </span>
      {s.score && <GameScore code={s.code} score={s.score} lost={s.lost} />}
    </div>
  )
}

/**
 * The room the side card keeps for the name, the record and the form, beside the score: the widest
 * record ("88-88 coming in") and the five results each need about 104 px.
 */
const IDENTITY_MIN = 112
/** The card’s fixed widths inside its padding (which 100cqi already leaves out): the logo (86) and the two gaps (2 × 20). */
const SIDE_FIXED = 86 + 40

/**
 * The score at 92 px where the card has room, smaller where not, so the name, record and form keep
 * IDENTITY_MIN. Its width at 92 px is measured in place, since it depends on the league's face (the
 * WNBA's wide type takes about 1.8 em for two digits, the NBA's about 1.1) and on the digits.
 */
function GameScore({
  code,
  score,
  lost
}: {
  code: string
  score: string
  lost: boolean
}): React.JSX.Element {
  const ref = useRef<HTMLSpanElement>(null)
  const [natural, setNatural] = useState<number | null>(null)
  // The root's marks (league, league styles, theme) change the face; the hook changes with them.
  const grounds = usePageGrounds()
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    let live = true
    const measure = (): void => {
      if (!live) return
      const kept = el.style.fontSize
      el.style.fontSize = '92px'
      const w = el.getBoundingClientRect().width
      el.style.fontSize = kept
      if (w > 0) setNatural(w)
    }
    measure()
    void document.fonts?.ready.then(measure)
    return () => {
      live = false
    }
  }, [score, grounds])
  const size =
    natural === null
      ? '92px'
      : `min(92px, calc((100cqi - ${SIDE_FIXED + IDENTITY_MIN}px) * ${(92 / natural).toFixed(4)}))`
  return (
    <span
      ref={ref}
      data-score={code}
      className={cn(
        'lg-display flex-none text-[92px] leading-[0.8] tabular-nums',
        lost && 'opacity-[0.76]'
      )}
      style={{ fontSize: size }}
    >
      {score}
    </span>
  )
}

function Header({
  view,
  themes,
  neutral,
  onOpenTeam
}: {
  view: GameHeader
  themes: GameSideThemes
  neutral: boolean | null
  onOpenTeam: (team: string) => void
}): React.JSX.Element {
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_210px_minmax(0,1fr)] overflow-hidden rounded-[var(--lg-radius)] border border-line bg-panel">
      <HeaderSideCard
        s={view.away}
        home={false}
        neutral={neutral}
        vars={themes.away}
        onOpenTeam={onOpenTeam}
      />
      <div
        className="flex flex-col items-center justify-center gap-2 px-3 py-4 text-center"
        title={themes.title ?? undefined}
        aria-describedby={themes.title ? 'game-clash-title' : undefined}
        data-clash={themes.rule}
      >
        <h1 className="lg-display m-0 text-[22px] leading-none">{view.status}</h1>
        <span className="text-[12px] leading-[1.35] text-fg-2">{view.line}</span>
        {view.place && <span className="text-[12px] leading-[1.35] text-fg-3">{view.place}</span>}
        {neutral === true && (
          <span className="text-[12px] leading-[1.35] text-fg-2" data-neutral="">
            Neutral site
          </span>
        )}
        {themes.title && (
          <span id="game-clash-title" className="sr-only">
            {themes.title}
          </span>
        )}
        {themes.note && (
          <span className="text-[11.5px] leading-[1.35] text-fg-3" data-clash-note="">
            {themes.note}
          </span>
        )}
      </div>
      <HeaderSideCard
        s={view.home}
        home
        neutral={neutral}
        vars={themes.home}
        onOpenTeam={onOpenTeam}
      />
    </header>
  )
}

const BOX_COLUMNS = `minmax(190px,1.6fr) ${BOX_HEAD.map((h) =>
  h === 'FG' || h === '3P' || h === 'FT' ? 'minmax(46px,1fr)' : 'minmax(38px,1fr)'
).join(' ')}`

function Box({
  side,
  season,
  seasonType,
  vars,
  onOpenPlayer,
  onOpenTeam
}: {
  side: BoxSide
  /** The game's season: a name's card reads it (T1913). */
  season: number
  /** The game's season type: a playoff box score's names read the playoffs. */
  seasonType: string
  /** The side's team tokens, for its head bar. */
  vars: Record<string, string>
  onOpenPlayer: (id: string) => void
  onOpenTeam: (team: string) => void
}): React.JSX.Element {
  const league = currentLeague().id
  const favourites = useFavourites()
  const teamRest = useLinkRest(side.id ? { kind: 'team', id: side.id, league } : null)
  const player = (
    r: BoxSide['starters'][number]
  ): React.ComponentProps<typeof MiniTable>['rows'][number] => ({
    key: r.id,
    title: `Open ${r.name}’s dashboard`,
    onOpen: () => onOpenPlayer(r.id),
    link: { kind: 'player', id: r.id, league },
    name: r.name,
    favourite: favourites.isFavourite('player', r.id),
    pick: <PickButton entity="player" id={r.id} name={r.name} />,
    cells: [
      <span key="n" className="flex min-w-0 items-center gap-2 font-sans text-[13px] font-medium">
        {/* The room the row's pick is laid over (T1916). */}
        <span aria-hidden="true" className="w-4 shrink-0" />
        <PlayerHeadshot league={league} playerId={r.id} name={r.name} size={26} />
        <FavouriteName kind="player" id={r.id}>
          {r.name}
        </FavouriteName>
        {r.position && (
          <span className="shrink-0 font-mono text-[10.5px] font-normal text-fg-3">
            {r.position}
          </span>
        )}
      </span>,
      ...r.cells.map((c, i) => (
        <span key={i} className={cn(i === r.cells.length - 1 && 'font-semibold')}>
          {c}
        </span>
      ))
    ]
  })
  const divider = (
    key: string,
    label: string
  ): React.ComponentProps<typeof MiniTable>['rows'][number] => ({
    key,
    cells: [
      <span
        key="l"
        className="font-sans text-[11px] font-semibold tracking-[0.04em] text-fg-3 uppercase"
      >
        {label}
      </span>
    ]
  })
  return (
    <section
      className="flex flex-col gap-2"
      aria-label={`${side.code} box score`}
      // The game's season and season type, which a name's card reads (T1913).
      data-season={season}
      data-season-type={seasonType}
    >
      <div
        style={vars as React.CSSProperties}
        data-box-head=""
        className="flex items-center gap-2.5 rounded-[var(--lg-radius)] border-l-4 border-[var(--team)] bg-[var(--team-panel)] py-2 pr-3 pl-3"
      >
        <RowLogo league={league} teamId={side.id} name={side.name} code={side.code} />
        {side.id ? (
          <button
            type="button"
            {...teamRest}
            onClick={() => side.id && onOpenTeam(side.id)}
            className="lg-display cursor-pointer text-[17px] leading-none hover:underline"
          >
            <FavouriteName kind="team" id={side.id}>
              {side.name}
            </FavouriteName>
          </button>
        ) : (
          <span className="lg-display text-[17px] leading-none">{side.name}</span>
        )}
        <span className="text-[12px] leading-none text-fg-3">
          {side.startersKnown ? 'Box score' : 'Box score · who started is not listed'}
        </span>
      </div>
      <div className={TABLE_SCROLL}>
        <MiniTable
          label={`${side.code} box score`}
          columns={BOX_COLUMNS}
          minWidth={960}
          head={['Player', ...BOX_HEAD]}
          rows={[
            ...(side.startersKnown ? [divider('s', 'Starters')] : []),
            ...side.starters.map(player),
            ...(side.bench.length ? [divider('b', 'Bench')] : []),
            ...side.bench.map(player),
            {
              key: 'totals',
              strong: true,
              cells: [
                <span key="t" className="font-sans">
                  Totals
                </span>,
                ...side.totals
              ]
            }
          ]}
        />
      </div>
      {side.shortfall && <div className="text-[12px] text-warn">{side.shortfall}</div>}
    </section>
  )
}

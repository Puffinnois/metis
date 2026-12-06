import { AssistNetwork } from '@/components/stats/AssistNetwork'
import { DoorMode } from '@/components/stats/Doorway'
import { CategoryTabs } from '@/components/stats/CategoryBar'
import { CategorySections } from '@/components/stats/CategorySections'
import { FavouriteName, FavouriteStar } from '@/components/stats/FavouriteStar'
import { MetricHead } from '@/components/stats/MetricCard'
import { ShotChart } from '@/components/stats/ShotChart'
import { useScreenState } from '@/lib/stats/session'
import { shotRequest } from '@/lib/stats/shotChart'
import { useCallback, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Segmented } from '@/components/stats/controls'
import { GameChart } from '@/components/stats/GameChart'
import { CompareToggle } from '@/components/stats/Tray'
import {
  Loading,
  MiniTable,
  NavButton,
  Notes,
  ResultChip,
  SectionHead,
  SplitTables,
  TabRow,
  TABLE_SCROLL
} from '@/components/stats/parts'
import { ScopeBar } from '@/components/stats/ScopeBar'
import {
  GlanceStrip,
  PageHero,
  PageToolbar,
  ResultsStrip,
  TeamPage,
  ToneChip
} from '@/components/stats/PageHero'
import { TeamLogo } from '@/components/pictures/TeamLogo'
import { pairOf, recordLine, seasonTeam, useLogoTile } from '@/lib/stats/pageTheme'
import { seasonLabel, useLeague } from '@/lib/stats/league'
import { linkRest } from '@/lib/linkRest'
import { RollingFigure } from '@/components/stats/RollingFigure'
import { FigureMark, MarkRow } from '@/components/stats/Mark'
import { useTeamMarks } from '@/lib/stats/useMarks'

/** The band's figures a league lead is marked on: the record and the margin (T1908). */
const TEAM_MARKED = ['team_win_pct', 'team_point_diff']
import { growDelay, useReveal } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { StatSection } from '@/components/stats/StatLines'
import { LineupsTab } from './StatsLineups'
import { TeamOnOff } from './StatsOnCourt'
import { useNoteContext } from '@/lib/dev/noteContext'
import { dashboardModes, sectionViews } from '@/lib/stats/dashboard'
import {
  categoryOfTab,
  categoryTab,
  pageSections,
  type PageSection
} from '@/lib/stats/categoryPage'
import { boardCategories, hasSides } from '@/lib/stats/categoryViews'
import { tabOf } from '@/lib/stats/leaderboard'
import { fmtStat } from '@/lib/stats/format'
import {
  defaultType,
  moveToSeason,
  rangeLabel,
  seasonOf,
  shortDay,
  typeLabel,
  type StatsScope
} from '@/lib/stats/scope'
import { teamPlace } from '@/lib/stats/standings'
import {
  gamesInScope,
  HISTORY_METRICS,
  historyQuery,
  historyRows,
  forecastTrend,
  forecastTrendNote,
  forecastTrendQuery,
  marginSeries,
  nextGame,
  noGamesNote,
  OVERVIEW_METRICS,
  RATINGS_SECTION,
  STRENGTH_SECTION,
  resultCards,
  ROSTER_METRICS,
  rosterQuery,
  rosterRows,
  scheduleRows,
  scorerRows,
  scorersQuery,
  TEAM_DASH_TABS,
  teamTabOf,
  teamGames,
  teamIn,
  teamPoolQuery,
  teamRecord,
  type TeamGame,
  type TeamTab
} from '@/lib/stats/team'
import {
  useAvailability,
  useCoaches,
  useSeasonGames,
  useStandings,
  useStatsQueries,
  useStatsQuery,
  type StatsData
} from '@/lib/stats/useStats'
import { splitTable } from '@/lib/stats/player'
import {
  playSplitTableNotes,
  TEAM_SPLIT_METRICS,
  teamSplitDefs,
  teamSplitQueries
} from '@/lib/stats/splits'
import { StatusChip } from '@/components/stats/StatusChip'
import { coachLines, tagsById } from '@/lib/stats/availability'
import { useFavourites } from '@/lib/stats/favourites'
import { TeamChooser } from '@/components/stats/TeamChooser'
import { teamChoices } from '@/lib/stats/teamSearch'
import type { BoardMode, StatsResult } from '@shared/stats/types'

/** The dashboard is about one team: never another team's answers while its own load. */
const FRESH = { keepLast: false }

interface TabProps {
  data: StatsData
  scope: StatsScope
  onScope: (scope: StatsScope) => void
  team: string
  name: string
  /** Every game of the season, from this team's side. */
  games: TeamGame[]
  mode: BoardMode
  onOpenPlayer: (id: string) => void
  onOpenGame: (id: string) => void
}

/** Header with the record and the standing, a results strip, and the tabs. */
export function StatsTeam({
  data,
  scope,
  onScope,
  team,
  onTeam,
  tab: asked,
  onTab,
  onOpenLeaderboard,
  onOpenPlayer,
  onOpenGame,
  onTrend
}: {
  data: StatsData
  scope: StatsScope
  onScope: (scope: StatsScope) => void
  team: string
  onTeam: (team: string) => void
  tab: TeamTab | string
  onTab: (tab: TeamTab) => void
  onOpenLeaderboard: () => void
  onOpenPlayer: (id: string) => void
  onOpenGame: (id: string) => void
  /** This dashboard's player or team over their seasons in Trends, on a metric or the one shown. */
  onTrend?: (metric?: string) => void
}): React.JSX.Element {
  const { value: all, error: gamesError } = useSeasonGames(scope.season, data.version)
  const { value: standings } = useStandings(scope.season, data.version)
  const [mode, setMode] = useScreenState<BoardMode>('team', 'mode', 'perGame')
  const games = useMemo(() => (all ? teamGames(all, team) : null), [all, team])
  const { code, name, exists } = teamIn(data.seasons, scope.season, team)
  // The categories the league has for teams (D52), in a strip under the page's own tabs; an old tab
  // id (Offense, Shots, Play by play) reads as the category that holds those metrics.
  const categories = useMemo(
    () => boardCategories(data.catalogue, tabOf('team', 'offense')),
    [data.catalogue]
  )
  const wanted = teamTabOf(asked)
  const wantedCategory = categoryOfTab(wanted)
  const tab: TeamTab =
    wantedCategory && !categories.some((c) => c.id === wantedCategory) ? 'overview' : wanted
  const category = categoryOfTab(tab)
  useNoteContext('team', { label: code, data: { team, code, tab } })
  const inScope = games ? gamesInScope(games, scope) : []
  const anyPlayed = inScope.some((g) => g.played)
  // The ratings read once for the page: the first section is the summary above the tabs, the rest
  // stay in the Overview.
  // The query hook keys on the query's text, so a new object each render reads nothing again.
  const rq = anyPlayed ? teamPoolQuery(OVERVIEW_METRICS, scope, mode) : null
  const ratings = useStatsQuery(rq, data.version, FRESH)
  const views = ratings.result
    ? sectionViews([RATINGS_SECTION, STRENGTH_SECTION], ratings.result, team, data.byId, mode, null)
    : null
  // The team's colours in the season in scope: a franchise that moved wears each city's (D56).
  const colours = pairOf(seasonTeam(data.seasons, scope.season, { id: team }))
  const props: TabProps = {
    data,
    scope,
    onScope,
    team,
    name,
    games: games ?? [],
    mode,
    onOpenPlayer,
    onOpenGame
  }
  // The page's mode goes with a statistic's L door: its board opens in it (T1910).
  return (
    <DoorMode mode={mode}>
      <TeamPage pair={colours} className="flex shrink-0 grow flex-col">
        <Header
          data={data}
          scope={scope}
          onScope={onScope}
          team={team}
          code={code}
          name={name}
          onTeam={onTeam}
          games={games}
          // The place reads the standings, which count the league's default games: every game in college.
          place={scope.seasonType === defaultType() ? teamPlace(standings, team) : null}
          colours={colours}
        />
        {/* Held at its height while the games or the ratings are read, so the tabs stay put; a
          failed read of the games ends the wait and says so. */}
        {(anyPlayed || !games) && (
          <GlanceStrip
            title="At a glance"
            note={[
              views?.[0]?.note,
              `Bar: percentile among the ${ratings.result?.rows.length ?? 0} teams, better to the right. Right: rank.`
            ]
              .filter(Boolean)
              .join(' · ')}
            lines={views?.[0]?.lines ?? null}
            error={ratings.error ?? gamesError}
            door={{ entity: 'team', id: team, name }}
          />
        )}
        <ResultsStrip cards={resultCards(inScope)} onOpenGame={onOpenGame} />
        <div className="flex flex-col gap-5 px-8 pt-5 pb-8">
          <TabRow label="Team dashboard" tabs={TEAM_DASH_TABS} value={tab} onChange={onTab}>
            <div className="mb-2 flex shrink-0 items-center gap-4">
              {onTrend && (
                <button
                  type="button"
                  onClick={() => onTrend()}
                  className="cursor-pointer text-[12.5px] font-medium whitespace-nowrap text-fg-2 hover:text-cobalt"
                >
                  Trends →
                </button>
              )}
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="cursor-pointer text-[12.5px] font-medium whitespace-nowrap text-fg-2 hover:text-cobalt"
              >
                Team leaderboards →
              </button>
            </div>
          </TabRow>
          <div className="-mt-3 border-b border-line">
            <CategoryTabs
              categories={categories}
              value={category ?? ''}
              withOverview={false}
              label="Stats by category"
              onChange={(id) => onTab(categoryTab(id))}
            />
          </div>
          {gamesError && <div className="text-[12.5px] text-bad">{gamesError}</div>}
          {games && !anyPlayed && (
            <div className="rounded-[8px] bg-panel-2 px-4 py-3 text-[13px] text-fg-2">
              {noGamesNote(name, exists, scope)}
            </div>
          )}
          {(tab === 'overview' ||
            category !== null ||
            tab === 'players' ||
            tab === 'on_off' ||
            tab === 'lineups' ||
            tab === 'splits') &&
            (anyPlayed || !games) && (
              <div className="self-start">
                <Segmented
                  label="Totals or rates"
                  value={mode}
                  options={dashboardModes()}
                  onChange={setMode}
                />
              </div>
            )}
          {tab === 'overview' && (
            <Overview
              {...props}
              anyPlayed={anyPlayed}
              views={views ? views.slice(1) : null}
              viewsError={ratings.error}
            />
          )}
          {category && anyPlayed && <CategoryTab key={category} {...props} category={category} />}
          {tab === 'players' && anyPlayed && <Players {...props} />}
          {tab === 'on_off' && anyPlayed && (
            <TeamOnOff data={data} scope={scope} team={team} onOpenPlayer={onOpenPlayer} />
          )}
          {tab === 'lineups' && (anyPlayed || !games) && (
            <LineupsTab
              data={data}
              scope={scope}
              team={team}
              mode={mode}
              onOpenPlayer={onOpenPlayer}
            />
          )}
          {tab === 'splits' && anyPlayed && <TeamSplits {...props} />}
          {tab === 'schedule' && <Schedule {...props} />}
        </div>
      </TeamPage>
    </DoorMode>
  )
}

function Header({
  data,
  scope,
  onScope,
  team,
  code,
  name,
  onTeam,
  games,
  place,
  colours
}: {
  data: StatsData
  scope: StatsScope
  onScope: (scope: StatsScope) => void
  team: string
  code: string
  name: string
  onTeam: (team: string) => void
  games: TeamGame[] | null
  place: string | null
  colours: ReturnType<typeof pairOf>
}): React.JSX.Element {
  const league = useLeague().id
  const tile = useLogoTile()
  const teams = seasonOf(data.seasons, scope.season)?.teams ?? []
  const inScope = games ? gamesInScope(games, scope) : []
  // Until the team's games arrive, the band shows no other team's record.
  const rec = games ? teamRecord(inScope) : null
  const line = recordLine(rec)
  // The record's and the margin's league leads (T1908), read once the band's figures are in. The
  // margin is per game, as the band writes it.
  const marks = useTeamMarks(team, TEAM_MARKED, scope, 'perGame', data, !!line?.margin)
  const format = (m: string) => (v: number) =>
    fmtStat(v, data.byId.get(m) ?? { unit: 'number', decimals: 1 }, 'perGame')
  const { value: staff } = useCoaches(team, scope.season, data.version)
  const coaches = coachLines(staff)
  const i = teams.findIndex((t) => t.id === team)
  const step = (d: number): void => {
    if (teams.length) onTeam(teams[(Math.max(i, 0) + d + teams.length) % teams.length].id)
  }
  return (
    <>
      <PageHero
        ghost={code}
        media={
          <TeamLogo
            league={league}
            teamId={team}
            name={name || code}
            code={code}
            size={tile ? 112 : 104}
            color={colours.primary}
            alternate={colours.alternate}
            tile={tile}
          />
        }
        kicker={place ?? undefined}
        title={name || code}
        star={<FavouriteStar kind="team" id={team} name={name || code} size="lg" />}
        sub={
          <>
            <span>{rangeLabel(scope, 'team')}</span>
            {/* Only the head coach on the band; the assistants are the Overview's staff line. */}
            {staff && (
              <span className="block">
                {coaches.head ? `Head coach ${coaches.head}` : 'No head coach listed'}
              </span>
            )}
          </>
        }
        aside={
          <div className="flex flex-col items-end gap-1" data-record="">
            <span
              title="Record"
              data-hero-figure="record"
              className="lg-display text-[84px] leading-[0.88] tabular-nums max-[1199px]:text-[64px]"
            >
              {/* No games in scope: a dash, not "0-0", over the line that says so. */}
              <RollingFigure value={rec && line?.margin ? rec.record : '—'} />
            </span>
            {line && (
              <span className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
                <span className="lg-display text-[13px] leading-none text-fg-2">{line.lead}</span>
                {line.margin && <ToneChip tone={line.tone}>{line.margin}</ToneChip>}
              </span>
            )}
            {/* The record's mark, else the margin's, on the row kept for it (T1908). It sits under
                both, so it names its figure; leading both, it names both and proves both. */}
            <MarkRow>
              <FigureMark
                marks={marks.team_win_pct.lead ? marks.team_win_pct : marks.team_point_diff}
                format={format(marks.team_win_pct.lead ? 'team_win_pct' : 'team_point_diff')}
                seasonName={seasonLabel}
                about={
                  marks.team_win_pct.lead && marks.team_point_diff.lead
                    ? 'in win percentage and margin'
                    : marks.team_win_pct.lead
                      ? 'in win percentage'
                      : 'in margin'
                }
                more={
                  marks.team_win_pct.lead && marks.team_point_diff.lead?.second != null
                    ? `In margin, second ${format('team_point_diff')(marks.team_point_diff.lead.second)}.`
                    : undefined
                }
              />
            </MarkRow>
          </div>
        }
      />
      <PageToolbar>
        <NavButton title="Previous team" onClick={() => step(-1)}>
          <ChevronLeft className="size-3.5" />
        </NavButton>
        <TeamChooser
          title="Team"
          value={team}
          choices={teamChoices(teams)}
          // A franchise with no team that season stays selected, so a move back returns to it.
          label={code}
          onChange={onTeam}
          className="h-[26px] font-mono"
        />
        <NavButton title="Next team" onClick={() => step(1)}>
          <ChevronRight className="size-3.5" />
        </NavButton>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {/* The team in the Compare tray, or out of it (T1916). */}
          <CompareToggle entity="team" id={team} name={name} />
          <ScopeBar scope={scope} seasons={data.seasons} entity="team" onChange={onScope} />
        </div>
      </PageToolbar>
    </>
  )
}

function ShareBar({ bar, text }: { bar: number; text: string }): React.JSX.Element {
  const { place, since, key } = useReveal('bars')
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 flex-1 overflow-hidden rounded-[3px] bg-line-2">
        <span
          key={key}
          className={cn('block h-full rounded-[3px] bg-cobalt', place !== null && 'm-grow')}
          style={
            {
              width: `${Math.max(2, Math.min(100, bar * 100))}%`,
              '--m-delay': place === null ? undefined : growDelay(place, since)
            } as React.CSSProperties
          }
        />
      </span>
      <span className="w-11 text-right font-semibold">{text}</span>
    </span>
  )
}

/** Who scores, the ratings, the next game, the margin by game, and the franchise by season. */
function Overview({
  data,
  scope,
  onScope,
  team,
  name,
  games,
  onOpenPlayer,
  onOpenGame,
  anyPlayed,
  views,
  viewsError
}: TabProps & {
  anyPlayed: boolean
  /** The page's ratings read, less the summary above the tabs. */
  views: ReturnType<typeof sectionViews> | null
  viewsError: string | null
}): React.JSX.Element {
  const sq = useMemo(() => (anyPlayed ? scorersQuery(team, scope) : null), [anyPlayed, team, scope])
  const scorers = useStatsQuery(sq, data.version, FRESH)
  const through = data.status?.through?.date ?? null
  const next = nextGame(games, through)
  const inScope = gamesInScope(games, scope)
  const favourites = useFavourites()
  const league = useLeague().id
  const rows = scorerRows(scorers.result, data.byId)
  const tq = useMemo(
    () => (anyPlayed ? forecastTrendQuery(team, scope) : null),
    [anyPlayed, team, scope]
  )
  const trend = forecastTrend(useStatsQuery(tq, data.version, FRESH).result, inScope)
  const { value: staff } = useCoaches(team, scope.season, data.version)
  const coaches = coachLines(staff)
  return (
    <div className="@container flex flex-col gap-7">
      {staff && (coaches.head || coaches.assistants) && (
        <p data-staff="" className="m-0 -mb-2 max-w-[960px] text-[12.5px] leading-[1.5] text-fg-2">
          <span className="lg-display mr-2 text-[13px] text-fg">Staff</span>
          {coaches.head ? `Head coach ${coaches.head}` : 'No head coach listed'}
          {coaches.assistants ? ` · Assistants ${coaches.assistants}` : ''}
        </p>
      )}
      {anyPlayed && (
        // A stat line needs 442px (StatLines' Line), which the narrower right column has from 1000px of
        // page; under that the two columns stack, rather than the ratings run past the window.
        <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-start gap-9 @max-[1000px]:grid-cols-1">
          <section className="flex flex-col gap-2.5">
            <SectionHead title="Who scores" note="Per game · share of the team’s points" />
            {scorers.result ? (
              <MiniTable
                label="Who scores"
                columns="minmax(0,1fr) 32px 44px 150px 44px 44px"
                head={['Player', 'G', 'PTS', 'Share', 'REB', 'AST']}
                rows={rows.map((r) => ({
                  key: r.id,
                  title: `Open ${r.name}’s dashboard`,
                  onOpen: () => onOpenPlayer(r.id),
                  link: { kind: 'player', id: r.id, league },
                  name: r.name,
                  favourite: favourites.isFavourite('player', r.id),
                  cells: [
                    <FavouriteName
                      key="n"
                      kind="player"
                      id={r.id}
                      className="font-sans text-[13px] font-medium"
                    >
                      {r.name}
                    </FavouriteName>,
                    <span key="g" className="text-fg-2">
                      {r.games}
                    </span>,
                    r.points,
                    <ShareBar key="s" bar={r.bar} text={r.shareText} />,
                    r.rebounds,
                    r.assists
                  ]
                }))}
              />
            ) : (
              <Loading error={scorers.error} />
            )}
          </section>
          <div className="flex flex-col gap-7">
            {next && (
              <button
                type="button"
                title="Open this game"
                {...linkRest({ kind: 'game', id: next.id, league })}
                onClick={() => onOpenGame(next.id)}
                className="flex cursor-pointer items-baseline justify-between gap-3 rounded-[10px] bg-panel p-4 text-left shadow-[0_0_0_1px_var(--line)] hover:bg-hover"
              >
                <span className="flex items-center gap-1 text-[15px] leading-none font-semibold">
                  Next: {next.home ? 'vs' : '@'}
                  <FavouriteName kind="team" id={next.opponent.id}>
                    {next.opponent.code}
                  </FavouriteName>
                </span>
                <span className="text-[12px] leading-none text-fg-3">
                  {shortDay(next.date)} · {next.home ? 'Home' : 'Away'}
                </span>
              </button>
            )}
            {views ? (
              views.map((v) => <StatSection key={v.title} section={v} />)
            ) : (
              <Loading error={viewsError} />
            )}
            <section className="flex flex-col gap-2.5">
              <SectionHead title="Margin by game" note={rangeLabel(scope, 'team')} />
              <GameChart
                series={marginSeries(inScope)}
                format={(x) => fmtStat(x, { unit: 'count', decimals: 0 })}
                label={`${name} margin by game`}
              />
            </section>
            {trend && (
              <section className="flex flex-col gap-2.5">
                <SectionHead title="Playoff odds" note={forecastTrendNote(trend.runs)} />
                <GameChart
                  series={trend.series}
                  format={(x) => `${Math.round(x)}%`}
                  height={150}
                  label={`${name} playoff odds by game`}
                />
              </section>
            )}
          </div>
        </div>
      )}
      <History data={data} scope={scope} onScope={onScope} team={team} />
    </div>
  )
}

/** One NBA id across its moves: the row reads each season's own name, so a relocation shows. */
function History({
  data,
  scope,
  onScope,
  team
}: Pick<TabProps, 'data' | 'scope' | 'onScope' | 'team'>): React.JSX.Element {
  const seasons = useMemo(() => data.seasons.map((s) => s.season), [data.seasons])
  const q = useMemo(
    () => (seasons.length ? historyQuery(team, seasons, scope) : null),
    [team, seasons, scope]
  )
  const { result, error } = useStatsQuery(q, data.version, FRESH)
  if (!result) return <Loading error={error} />
  const head = HISTORY_METRICS.map((id) => <MetricHead key={id} id={id} info={data.byId.get(id)} />)
  return (
    <section className="flex flex-col gap-2.5">
      <SectionHead
        title="Season by season"
        note={`${typeLabel(scope.seasonType)} · one franchise, under each season’s name · a row opens that season`}
      />
      <MiniTable
        label="Season by season"
        columns={`64px 44px minmax(170px,1.6fr) ${head.map(() => 'minmax(48px,1fr)').join(' ')}`}
        head={['Season', 'Team', 'Name', ...head]}
        left={[1, 2]}
        rows={historyRows(result, data.byId).map((r) => ({
          key: String(r.season),
          title: `Open ${r.label}`,
          onOpen: () => onScope(moveToSeason(scope, r.season, data.seasons)),
          cells: [
            <span key="s" className="font-sans text-[13px] font-medium">
              {r.label}
            </span>,
            <span key="c" className="font-semibold">
              {r.code ?? ''}
            </span>,
            <span key="n" className="font-sans text-[12.5px] text-fg-2">
              {r.name}
            </span>,
            ...r.cells
          ]
        }))}
      />
    </section>
  )
}

/**
 * A category's tab (D52): its sections ranked among the league's teams, each folding and reading its
 * own metrics. A specific category shows the team's side or its opponents' (`teamSide`), as the
 * leaderboard does; Offense and Defense hold their end. Shooting opens on the shot chart of that side,
 * and Playmaking ends on who assisted whom, as the Shots and Play by play tabs did.
 */
function CategoryTab(props: TabProps & { category: string }): React.JSX.Element {
  const { data, scope, team, mode, category, onOpenPlayer } = props
  const [side, setSide] = useState<'offense' | 'defense'>('offense')
  const sided = hasSides(tabOf('team', side), category)
  const tab = tabOf('team', sided ? side : 'offense')
  const sections = useMemo(
    () => pageSections(data.catalogue, tab, category),
    [data.catalogue, tab, category]
  )
  const query = useCallback(
    (metrics: string[]) => teamPoolQuery(metrics, scope, mode),
    [scope, mode]
  )
  const view = useCallback(
    (section: PageSection, result: StatsResult) =>
      sectionViews([section], result, team, data.byId, mode, null),
    [team, data.byId, mode]
  )
  const note = useCallback(
    (result: StatsResult) => `Percentiles and ranks among the ${result.rows.length} teams.`,
    []
  )
  const shots = useMemo(() => shotRequest('team', team, scope, side), [team, scope, side])
  return (
    <div className="flex flex-col gap-7">
      {sided && (
        <div className="self-start">
          <Segmented
            label="Team or opponents"
            value={side}
            options={[
              { value: 'offense', label: 'Team' },
              { value: 'defense', label: 'Opponents' }
            ]}
            onChange={setSide}
          />
        </div>
      )}
      {category === 'shooting' && (
        <ShotChart
          request={shots}
          version={data.version}
          title={side === 'offense' ? 'Shot chart' : 'Shot chart against'}
          against={side === 'defense'}
        />
      )}
      {sections.length === 0 ? (
        <p className="m-0 text-[12.5px] text-fg-3">
          No {side === 'defense' ? "opponents'" : "team's own"} metrics in this category.
        </p>
      ) : (
        <CategorySections
          key={`${category}:${tab.id}`}
          sections={sections}
          subject={team}
          query={query}
          view={view}
          note={note}
          version={data.version}
        />
      )}
      {category === 'playmaking' && (
        <AssistNetwork
          entity="team"
          id={team}
          scope={scope}
          version={data.version}
          onOpenPlayer={onOpenPlayer}
        />
      )}
    </div>
  )
}

/** Everyone who played for the team in scope: a traded player's games here, not their season. */
function Players({ data, scope, team, mode, onOpenPlayer }: TabProps): React.JSX.Element {
  const q = useMemo(() => rosterQuery(team, scope, mode), [team, scope, mode])
  const { result, error } = useStatsQuery(q, data.version, FRESH)
  const ids = useMemo(() => (result?.rows ?? []).map((r) => r.id), [result])
  // The latest report is about now, so only the newest season carries it.
  const favourites = useFavourites()
  const current = scope.season === data.seasons[0]?.season
  const { value: listed } = useAvailability(current ? ids : [], data.version)
  const tags = tagsById(listed)
  const league = useLeague().id
  if (!result) return <Loading error={error} />
  const head = ROSTER_METRICS.map((id) => <MetricHead key={id} id={id} info={data.byId.get(id)} />)
  return (
    <section className="flex flex-col gap-2.5">
      <SectionHead title="Players" note="Their games for this team, most minutes first" />
      <div className={TABLE_SCROLL}>
        <MiniTable
          label="Players"
          columns={`minmax(170px,1.6fr) 28px 32px ${head.map(() => 'minmax(48px,1fr)').join(' ')}`}
          minWidth={1020}
          head={['Player', 'Pos', 'G', ...head]}
          left={[1]}
          rows={rosterRows(result, data.byId, mode).map((r) => ({
            key: r.id,
            title: `Open ${r.name}’s dashboard`,
            onOpen: () => onOpenPlayer(r.id),
            link: { kind: 'player', id: r.id, league },
            name: r.name,
            favourite: favourites.isFavourite('player', r.id),
            cells: [
              <span key="n" className="flex items-center gap-2 font-sans text-[13px] font-medium">
                <FavouriteName kind="player" id={r.id}>
                  {r.name}
                </FavouriteName>
                {tags.get(r.id) && tags.get(r.id)?.status !== 'Available' && (
                  <StatusChip tag={tags.get(r.id)!} compact />
                )}
              </span>,
              <span key="p" className="font-semibold text-fg-2">
                {r.position ?? ''}
              </span>,
              <span key="g" className="text-fg-2">
                {r.games}
              </span>,
              ...r.cells
            ]
          }))}
        />
      </div>
      <Notes notes={result.notes} />
    </section>
  )
}

/**
 * The team's game splits from the engine's filters, then its quarters, clutch, the score, the last
 * minutes and garbage time from the play by play, then by month and by opponent.
 */
function TeamSplits({ data, scope, team, mode }: TabProps): React.JSX.Element {
  const season = seasonOf(data.seasons, scope.season)
  const defs = useMemo(() => teamSplitDefs(season), [season])
  const queries = useMemo(
    () => teamSplitQueries(team, defs, scope, mode),
    [team, defs, scope, mode]
  )
  const { results, error } = useStatsQueries(queries, data.version)
  if (!results) return <Loading error={error} />
  const groups = splitTable(results, defs, season, data.byId, mode, TEAM_SPLIT_METRICS)
  const head = TEAM_SPLIT_METRICS.map((id) => (
    <MetricHead key={id} id={id} info={data.byId.get(id)} />
  ))
  return (
    <div className="flex flex-col gap-6">
      <SplitTables groups={groups} head={head} />
      <Notes notes={playSplitTableNotes(results, scope)} />
    </div>
  )
}

/** Every game in the scope's season type, with its result and the record after it. */
function Schedule({ data, scope, games, onOpenGame }: TabProps): React.JSX.Element {
  const rows = scheduleRows(gamesInScope(games, scope), data.status?.through?.date ?? null)
  const inScope = gamesInScope(games, scope)
  const league = useLeague().id
  return (
    <section className="flex max-w-[640px] flex-col gap-2.5">
      <SectionHead
        title="Schedule"
        note={`${inScope.filter((g) => g.played).length} of ${inScope.length} played · ${typeLabel(scope.seasonType)}`}
      />
      <MiniTable
        label="Schedule"
        columns="60px minmax(70px,1fr) 80px 116px 60px"
        head={['Date', 'Opponent', 'Type', 'Result', 'Record']}
        left={[1, 2, 3]}
        rows={rows.map((r) => ({
          key: r.key,
          title: 'Open this game',
          onOpen: () => onOpenGame(r.key),
          link: { kind: 'game', id: r.key, league },
          cells: [
            <span key="d" className="text-fg-3">
              {r.date}
            </span>,
            // The row is a game, not a favourite: the opponent is marked, the row not edged.
            <FavouriteName
              key="o"
              kind="team"
              id={r.opponentId}
              className="font-semibold whitespace-nowrap"
            >
              {r.opponent}
            </FavouriteName>,
            <span key="t" className="text-fg-3">
              {r.type ?? ''}
            </span>,
            r.status ? (
              <span key="s" className="text-[11.5px] text-warn">
                {r.status}
              </span>
            ) : (
              <ResultChip key="s" result={r.result} score={r.score} />
            ),
            <span key="r" className="text-fg-2">
              {r.record}
            </span>
          ]
        }))}
      />
    </section>
  )
}

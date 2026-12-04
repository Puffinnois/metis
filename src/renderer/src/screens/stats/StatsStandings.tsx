import { useMemo } from 'react'
import { MetricHead } from '@/components/stats/MetricCard'
import { BandSwitch, LeagueBand } from '@/components/stats/LeagueBand'
import { Loading, Notes } from '@/components/stats/parts'
import { ScopeBar } from '@/components/stats/ScopeBar'
import { StandingsCard } from '@/components/stats/StandingsTable'
import { TeamLogo } from '@/components/pictures/TeamLogo'
import { useScreenState } from '@/lib/stats/session'
import { useFavourites } from '@/lib/stats/favourites'
import type { StatsScope } from '@/lib/stats/scope'
import {
  forecastCells,
  forecastNote,
  forecastQuery,
  HEAD_METRICS,
  linesLegend,
  linesNote,
  standingsColumns,
  standingsHead,
  standingsLines,
  standingsNotes,
  standingsTables,
  standingsViews,
  strengthCells,
  strengthQuery,
  tableLeader,
  type StandingsLeader,
  type StandingsView
} from '@/lib/stats/standings'
import { useStandings, useStatsQuery, type StatsData } from '@/lib/stats/useStats'
import { inProgress as seasonInProgress } from '@/lib/stats/trends'
import { currentLeague, seasonLabel, useLeague } from '@/lib/stats/league'
import { useLinkRest } from '@/lib/linkRest'
import type { LeagueId } from '@shared/leagues'

/** A table's leader on the band: the logo on its tile, the group, the record, the name. */
function LeaderChip({
  leader,
  league,
  onOpen
}: {
  leader: StandingsLeader
  league: LeagueId
  onOpen: () => void
}): React.JSX.Element {
  const rest = useLinkRest({ kind: 'team', id: leader.teamId, league })
  return (
    <button
      type="button"
      {...rest}
      onClick={onOpen}
      title={`Open the ${leader.name}`}
      className="flex cursor-pointer items-center gap-2.5 rounded-[var(--lg-radius)] py-2.5 pr-4 pl-2.5 text-left hover:underline"
      style={{
        background: 'var(--lg-hero-chip)',
        border: '1px solid var(--lg-hero-line)',
        color: 'var(--lg-hero-fg)'
      }}
    >
      <span className="flex size-11 flex-none items-center justify-center rounded-[min(var(--lg-radius),50%)] bg-white p-[5px]">
        <TeamLogo
          league={league}
          teamId={leader.teamId}
          name={leader.name}
          code={leader.code}
          size={34}
        />
      </span>
      <span className="flex flex-col gap-[3px]">
        <span className="text-[11px] font-semibold" style={{ color: 'var(--lg-hero-sub)' }}>
          Leads the {leader.group}
        </span>
        <span className="lg-display leading-none" style={{ fontSize: 'var(--lg-page-figure)' }}>
          {leader.record}
        </span>
        <span className="text-[12px] font-semibold">{leader.name}</span>
      </span>
    </button>
  )
}

/**
 * The published standings of a season, by conference or by division (T1907, the Standings board):
 * the season on its own row, the league's band with the title, the grouping and each table's leader,
 * then a card a table with the playoff lines where the season's format draws them.
 */
export function StatsStandings({
  data,
  scope,
  onScope,
  onOpenTeam
}: {
  data: StatsData
  scope: StatsScope
  onScope: (scope: StatsScope) => void
  onOpenTeam: (team: string) => void
}): React.JSX.Element {
  const [view, setView] = useScreenState<StandingsView>('standings', 'view', 'conference')
  const { value: rows, error } = useStandings(scope.season, data.version)
  const league = useLeague()
  // Metis's own columns, beside the published ones; blank until they answer.
  const favourites = useFavourites()
  const sq = useMemo(() => strengthQuery(scope.season), [scope.season])
  const strength = strengthCells(useStatsQuery(sq, data.version, { keepLast: false }).result)
  // The season forecast, for the season in progress only (`forecastQuery` says why): not one the
  // league has finished, though the data runs through it (the WNBA's in November).
  const inProgress = seasonInProgress(scope.season, data.status)
  // A league with no models fitted, or no forecast (the college leagues, D44), has none to show.
  const models = currentLeague().models
  const forecasts = models !== null && models.forecastUnavailable === undefined
  const fq = useMemo(
    () => (inProgress && forecasts ? forecastQuery(scope.season) : null),
    [inProgress, forecasts, scope.season]
  )
  const forecast = forecastCells(useStatsQuery(fq, data.version, { keepLast: false }).result)
  const tables = rows ? standingsTables(rows, view, strength, forecast) : []
  const shownView = rows && standingsViews(rows).length === 1 ? 'conference' : view
  const lines = standingsLines(shownView, scope.season, league)
  const legend = linesLegend(lines)
  const note = linesNote(lines)
  const head = standingsHead(forecast, rows)
  const leaders = tables.map(tableLeader).filter((l): l is StandingsLeader => l !== null)
  return (
    <div className="flex flex-col">
      <div className="border-b border-line-2 bg-paper px-5 py-2">
        <ScopeBar scope={scope} seasons={data.seasons} onChange={onScope} labelled seasonOnly />
      </div>
      <LeagueBand>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-7">
          <div className="flex flex-col gap-1.5">
            <h1 className="lg-display m-0 leading-[0.9]" style={{ fontSize: 'var(--lg-page-h1)' }}>
              Standings
            </h1>
            <div className="text-[12.5px]" style={{ color: 'var(--lg-hero-sub)' }}>
              {seasonLabel(scope.season)} ·{' '}
              {league.standingsWords ?? `Regular season, as the ${league.name} publishes it`}
              {inProgress ? ', to date' : ''}
            </div>
          </div>
          {(standingsViews(rows).length > 1 || legend.length > 0) && (
            <div className="flex flex-col gap-2">
              {standingsViews(rows).length > 1 && (
                <BandSwitch
                  label="Conference or division"
                  size="sm"
                  options={[
                    { value: 'conference' as const, label: 'Conference' },
                    { value: 'division' as const, label: 'Division' }
                  ]}
                  value={view}
                  onChange={setView}
                />
              )}
              {legend.length > 0 && (
                <div
                  className="flex gap-3.5 text-[12px]"
                  style={{ color: 'var(--lg-hero-sub)' }}
                  data-standings-legend=""
                >
                  {legend.map((l) => (
                    <span key={l.label} className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="w-[22px]"
                        style={{
                          borderTop: `2px ${l.dashed ? 'dashed' : 'solid'} var(--lg-hero-fg)`
                        }}
                      />
                      {l.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
          {leaders.length > 0 && leaders.length <= 2 && (
            <div className="ml-auto flex flex-wrap gap-2.5">
              {leaders.map((l) => (
                <LeaderChip
                  key={l.teamId + l.group}
                  leader={l}
                  league={league.id}
                  onOpen={() => onOpenTeam(l.teamId)}
                />
              ))}
            </div>
          )}
        </div>
      </LeagueBand>
      <div className="flex flex-col gap-[22px] px-8 pt-5 pb-[30px]">
        {!rows ? (
          <Loading error={error} />
        ) : (
          <>
            {tables.map((t) => (
              <section key={t.title} className="flex flex-col">
                <div className="mb-2 flex items-baseline gap-2.5">
                  <h2
                    className="lg-display m-0 leading-none"
                    style={{ fontSize: 'var(--lg-page-h2)' }}
                  >
                    {t.title}
                  </h2>
                  {note && <span className="text-[12px] text-fg-3">{note}</span>}
                </div>
                <StandingsCard
                  table={t}
                  head={head}
                  headCells={head.map((h) =>
                    HEAD_METRICS[h] ? (
                      <MetricHead key={h} id={h} label={h} info={data.byId.get(HEAD_METRICS[h])} />
                    ) : (
                      h
                    )
                  )}
                  columns={standingsColumns(forecast, rows)}
                  lines={lines}
                  league={league.id}
                  leagueName={league.name}
                  isFavourite={(id) => favourites.isFavourite('team', id)}
                  onOpen={onOpenTeam}
                  minWidth={forecast ? 1400 : 1200}
                />
              </section>
            ))}
            <div className="max-w-[900px] leading-normal">
              <Notes
                notes={[
                  ...standingsNotes(scope.season, rows),
                  ...(forecast ? [forecastNote(forecast.runs, scope.season)] : []),
                  // Why a season in progress has no forecast where the league has none.
                  ...(inProgress && models?.forecastUnavailable ? [models.forecastUnavailable] : [])
                ]}
              />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

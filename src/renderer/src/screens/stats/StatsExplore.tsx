import { ScopeBar } from '@/components/stats/ScopeBar'
import { BandSwitch, LeagueBand } from '@/components/stats/LeagueBand'
import { dashboardModes } from '@/lib/stats/dashboard'
import { cn } from '@/lib/utils'
import type { ChartState } from '@/lib/stats/chart'
import type { CompareState } from '@/lib/stats/compare'
import { EXPLORE_TABS, type ExploreSubject, type ExploreTab } from '@/lib/stats/explore'
import type { StatsScope } from '@/lib/stats/scope'
import type { TrendsState } from '@/lib/stats/trends'
import type { StatsData } from '@/lib/stats/useStats'
import { StatsChart } from '@/screens/stats/StatsChart'
import { StatsCompare } from '@/screens/stats/StatsCompare'
import { StatsTrends } from '@/screens/stats/StatsTrends'
import { onPress } from '@/lib/press'

/** Explore: Chart, Compare and Trends over the shared scope, each tab's state kept by the app. */
export function StatsExplore({
  data,
  scope,
  onScope,
  tab,
  onTab,
  chart,
  onChart,
  compare,
  onCompare,
  trends,
  onTrends,
  trendsFallback,
  openCompare,
  onOpenPlayer,
  onOpenTeam
}: {
  data: StatsData
  scope: StatsScope
  onScope: (scope: StatsScope) => void
  tab: ExploreTab
  onTab: (tab: ExploreTab) => void
  chart: ChartState
  onChart: (update: (state: ChartState) => ChartState) => void
  compare: CompareState
  onCompare: (update: (state: CompareState) => CompareState) => void
  trends: TrendsState
  onTrends: (update: (state: TrendsState) => TrendsState) => void
  /** Trends' player or team when none is picked: the one a dashboard showed last. */
  trendsFallback: ExploreSubject | null
  /** Compare with these players or teams in it. */
  openCompare: (subjects: ExploreSubject[]) => void
  onOpenPlayer: (id: string) => void
  onOpenTeam: (id: string) => void
}): React.JSX.Element {
  // Last N of the team's games is offered for players only, so the scope bar follows the tab.
  const entity = tab === 'chart' ? chart.entity : tab === 'compare' ? compare.entity : 'player'
  return (
    <div className="flex flex-col">
      <div className="border-b border-line-2 bg-paper px-5 py-2">
        <ScopeBar
          scope={scope}
          seasons={data.seasons}
          entity={entity}
          onChange={onScope}
          labelled
        />
      </div>
      <LeagueBand>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-[26px]">
          <h1
            className="lg-display m-0 leading-[0.9]"
            style={{ fontSize: 'calc(var(--lg-page-h1) * 0.76)' }}
          >
            Explore
          </h1>
          <div role="tablist" aria-label="Explore" className="flex gap-1.5">
            {EXPLORE_TABS.map((t) => {
              const on = t.id === tab
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  {...onPress(() => onTab(t.id))}
                  className={cn(
                    'group lg-skew h-[34px] cursor-pointer rounded-[var(--lg-pill)] px-[18px] text-[13.5px] font-bold outline-none'
                  )}
                  style={
                    on
                      ? {
                          border: '1px solid var(--lg-seg-on)',
                          backgroundColor: 'var(--lg-seg-on)',
                          backgroundImage: 'var(--lg-gloss)',
                          color: 'var(--lg-seg-on-fg)'
                        }
                      : { border: '1px solid var(--lg-hero-line)', color: 'var(--lg-hero-fg)' }
                  }
                >
                  <span className="lg-unskew rounded-[2px] outline-offset-2 group-focus-visible:outline-2 group-focus-visible:outline-[var(--lg-hero-fg)] group-focus-visible:outline-solid">
                    {t.label}
                  </span>
                </button>
              )
            })}
          </div>
          {tab === 'chart' && (
            <div className="ml-auto flex items-center gap-2">
              <span className="text-[12px]" style={{ color: 'var(--lg-hero-sub)' }}>
                Figures
              </span>
              <BandSwitch
                label="Totals or per game"
                size="sm"
                options={dashboardModes()}
                value={chart.mode}
                onChange={(mode) => onChart((s) => ({ ...s, mode }))}
              />
            </div>
          )}
        </div>
      </LeagueBand>
      <div className="flex flex-col gap-5 px-6 pt-[18px] pb-[26px]">
        {tab === 'chart' && (
          <StatsChart
            data={data}
            scope={scope}
            onScope={onScope}
            state={chart}
            onState={onChart}
            onOpenPlayer={onOpenPlayer}
            onOpenTeam={onOpenTeam}
            onCompare={openCompare}
          />
        )}
        {tab === 'compare' && (
          <StatsCompare
            data={data}
            scope={scope}
            state={compare}
            onState={onCompare}
            onOpenPlayer={onOpenPlayer}
            onOpenTeam={onOpenTeam}
          />
        )}
        {tab === 'trends' && (
          <StatsTrends
            data={data}
            scope={scope}
            state={trends}
            onState={onTrends}
            fallback={trendsFallback}
            onOpenPlayer={onOpenPlayer}
            onOpenTeam={onOpenTeam}
          />
        )}
      </div>
    </div>
  )
}

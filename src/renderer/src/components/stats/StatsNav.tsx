import { DevChip } from '@/components/dev/DevChip'
import { Mark, VersionTag } from '@/components/edition'
import { HistoryButtons, type HistoryControls } from '@/components/stats/HistoryButtons'
import type { TrailFrom } from '@/components/stats/Trail'
import { SettingsButton } from '@/components/settings/SettingsDialog'
import { LeagueMenu } from '@/components/stats/LeagueMenu'
import { UpdatePill } from '@/components/UpdatePill'
import type { NavLocation } from '@/lib/navHistory'
import { freshness, statusTone } from '@/lib/stats/scope'
import { NAV_ITEMS, type StatsScreen } from '@/lib/stats/screens'
import { cn } from '@/lib/utils'
import type { StatsStatus } from '@shared/stats/types'
import type { UpdateState } from '@shared/types'
import { onPress } from '@/lib/press'

/** The history as the shell shows it (D59, T1914): Back and its list, Forward, and the trail. */
export interface ShellHistory extends HistoryControls {
  /** Where the page on screen was reached from; null for a screen opened from the nav. */
  from: TrailFrom | null
}

interface StatsNavProps {
  current: StatsScreen
  onNavigate: (screen: StatsScreen) => void
  status: StatsStatus | null
  update: UpdateState
  version: string | null
  /** Back, Forward and Back's list; both greyed out without a history (a screen rendered alone). */
  history?: ShellHistory
  onOpenUpdate: () => void
  onToggleTheme: () => void
  /** A page of any league: the league menu's move to the same player in the paired league. */
  onOpenPage?: (location: NavLocation) => void
}

/**
 * The nav (D58, T1905): 52px; the back and forward arrows (T1914), the mark, "Metis" in the league's display type, the
 * version and the league menu; the screens, the one on show underlined in the league's accent; the
 * status line (it opens the Data panel), the update pill, the theme and Settings.
 */
const noop = (): void => undefined

export function StatsNav({
  current,
  onNavigate,
  status,
  update,
  version,
  history,
  onOpenUpdate,
  onToggleTheme,
  onOpenPage
}: StatsNavProps): React.JSX.Element {
  const tone = statusTone(status)
  return (
    <nav
      className="relative z-[3] flex h-[52px] shrink-0 items-center gap-4 bg-panel pr-3.5 pl-5 max-[1199px]:gap-2.5"
      style={{ borderBottom: 'var(--lg-rule) solid var(--line)' }}
    >
      <div className="flex shrink-0 items-center gap-2">
        <HistoryButtons
          canGoBack={history?.canGoBack ?? false}
          canGoForward={history?.canGoForward ?? false}
          onBack={history?.onBack ?? noop}
          onForward={history?.onForward ?? noop}
          list={history?.list ?? []}
          onGo={history?.onGo ?? noop}
          backTo={history?.backTo}
          forwardTo={history?.forwardTo}
        />
        <Mark />
        <span className="lg-display text-[16px] leading-none">Metis</span>
        {/* At the narrowest windows the version gives way, so every screen's name stays in view. */}
        <span className="max-[1099px]:hidden">
          <VersionTag version={version} />
        </span>
      </div>
      <LeagueMenu onOpenPage={onOpenPage} />
      <DevChip />
      <div className="flex shrink-0 items-stretch gap-0.5 self-stretch text-[13px] leading-none">
        {NAV_ITEMS.map(({ id, label }) => {
          // Players and Teams open the dashboards; the leaderboards are under them.
          const on =
            current === id ||
            (id === 'team' && current === 'teams') ||
            (id === 'player' && current === 'players')
          return (
            <button
              key={id}
              type="button"
              aria-current={on ? 'page' : undefined}
              {...onPress(() => onNavigate(id))}
              className={cn(
                'flex cursor-pointer items-center border-b-2 px-[9px] whitespace-nowrap max-[1199px]:px-1.5 transition-colors duration-[var(--motion-fast)]',
                on
                  ? 'border-[var(--lg-accent-ink)] font-semibold text-fg'
                  : 'border-transparent font-medium text-fg-2 hover:text-fg'
              )}
            >
              {label}
            </button>
          )
        })}
      </div>
      <div className="ml-auto flex min-w-0 items-center gap-2 text-[13px] leading-none font-medium text-fg-2">
        <button
          type="button"
          // The drive scripts find the status line by this, since its title carries the status.
          data-status-line=""
          title={`${freshness(status)}. Opens the Data panel.`}
          aria-current={current === 'data' ? 'page' : undefined}
          onClick={() => onNavigate('data')}
          className={cn(
            'flex h-[30px] min-w-0 cursor-pointer items-center gap-[7px] rounded-[var(--lg-pill)] px-2.5 text-[12px] font-normal text-fg-3 hover:bg-hover hover:text-fg',
            tone === 'warn' && 'text-warn'
          )}
        >
          {tone && (
            <span
              aria-hidden="true"
              data-status-tone={tone}
              className={cn(
                'size-1.5 shrink-0 rounded-full',
                tone === 'warn'
                  ? 'bg-warn'
                  : tone === 'busy'
                    ? 'animate-pulse bg-cobalt'
                    : 'bg-good'
              )}
            />
          )}
          {/* Read aloud at every width; shown, cut short if need be, where there is room. */}
          <span className="truncate max-[1099px]:sr-only">{freshness(status)}</span>
        </button>
        <UpdatePill state={update} onOpen={onOpenUpdate} />
        <button
          type="button"
          title="Switch theme"
          aria-label="Switch theme"
          onClick={onToggleTheme}
          className="flex size-8 cursor-pointer items-center justify-center rounded-[var(--lg-pill)] border border-line bg-panel-2 text-fg-2 hover:bg-hover hover:text-fg"
        >
          <span className="size-[13px] rounded-full border-[1.5px] border-current bg-[linear-gradient(90deg,currentColor_50%,transparent_50%)]" />
        </button>
        <SettingsButton onOpenData={() => onNavigate('data')} />
      </div>
    </nav>
  )
}

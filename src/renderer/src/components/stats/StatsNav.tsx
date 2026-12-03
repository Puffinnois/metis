import { DevChip } from '@/components/dev/DevChip'
import { BackButton, Mark, VersionTag } from '@/components/edition'
import { LeagueMenu } from '@/components/stats/LeagueMenu'
import { UpdatePill } from '@/components/UpdatePill'
import type { NavLocation } from '@/lib/navHistory'
import { freshness } from '@/lib/stats/scope'
import { NAV_ITEMS, type StatsScreen } from '@/lib/stats/screens'
import { cn } from '@/lib/utils'
import type { StatsStatus } from '@shared/stats/types'
import type { UpdateState } from '@shared/types'

interface StatsNavProps {
  current: StatsScreen
  onNavigate: (screen: StatsScreen) => void
  status: StatsStatus | null
  update: UpdateState
  version: string | null
  /** Back to the page before; off when there is none. */
  canGoBack?: boolean
  onBack?: () => void
  onOpenUpdate: () => void
  onToggleTheme: () => void
  /** A page of any league: the league menu's move to the same player in the paired league. */
  onOpenPage?: (location: NavLocation) => void
}

/**
 * The nav (D58, T1905): 52px; the back arrow, the mark, "Metis" in the league's display type, the
 * version and the league menu; the screens, the one on show underlined in the league's accent; the
 * status line (it opens the Data panel), the update pill and the theme.
 */
export function StatsNav({
  current,
  onNavigate,
  status,
  update,
  version,
  canGoBack = false,
  onBack,
  onOpenUpdate,
  onToggleTheme,
  onOpenPage
}: StatsNavProps): React.JSX.Element {
  const trouble = status && !status.noData && (!status.available || status.noRoom)
  return (
    <nav
      className="relative z-[3] flex h-[52px] shrink-0 items-center gap-4 bg-panel pr-3.5 pl-5"
      style={{ borderBottom: 'var(--lg-rule) solid var(--line)' }}
    >
      <div className="flex items-center gap-2">
        <BackButton enabled={canGoBack} onBack={onBack} />
        <Mark />
        <span className="lg-display text-[16px] leading-none">Metis</span>
        <VersionTag version={version} />
      </div>
      <LeagueMenu onOpenPage={onOpenPage} />
      <DevChip />
      <div className="flex items-stretch gap-0.5 self-stretch text-[13px] leading-none">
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
              onClick={() => onNavigate(id)}
              className={cn(
                'flex cursor-pointer items-center border-b-2 px-[9px] transition-colors duration-[var(--motion-fast)]',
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
      <div className="ml-auto flex items-center gap-2 text-[13px] leading-none font-medium text-fg-2">
        <button
          type="button"
          title="Opens the Data panel"
          aria-current={current === 'data' ? 'page' : undefined}
          onClick={() => onNavigate('data')}
          className={cn(
            'flex h-[30px] cursor-pointer items-center gap-[7px] rounded-[var(--lg-pill)] px-2.5 text-[12px] font-normal text-fg-3 hover:bg-hover hover:text-fg',
            trouble && 'text-bad'
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              'size-1.5 rounded-full',
              trouble ? 'bg-bad' : status?.busy ? 'animate-pulse bg-cobalt' : 'bg-good'
            )}
          />
          {freshness(status)}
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
      </div>
    </nav>
  )
}

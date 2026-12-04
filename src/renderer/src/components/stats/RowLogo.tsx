import { TeamLogo } from '@/components/pictures/TeamLogo'
import type { LeagueId } from '@shared/leagues'
import type { StatsTeam } from '@shared/stats/types'

/**
 * A team's logo in a table row (T1907), as the league home draws it: a 16 px logo on a 20 px tile,
 * the tile light on a dark ground (`--lg-tile`) so a dark mark stays legible. A team with no logo, or
 * with pictures off, shows its monogram in the same place, so no column moves.
 */
export function RowLogo({
  league,
  team,
  teamId,
  name,
  code
}: {
  league: LeagueId
  /** The team, when the season's teams know it: its id and colours. */
  team?: StatsTeam
  /** The team's id when the row is the team itself. */
  teamId?: string | null
  name: string
  code: string | null
}): React.JSX.Element {
  return (
    <span
      data-row-logo
      className="flex size-5 flex-none items-center justify-center rounded-[4px]"
      style={{ background: 'var(--lg-tile)' }}
    >
      <TeamLogo
        league={league}
        teamId={teamId ?? team?.id ?? null}
        name={team?.name ?? name}
        code={code}
        size={16}
        decorative
        lazy
      />
    </span>
  )
}

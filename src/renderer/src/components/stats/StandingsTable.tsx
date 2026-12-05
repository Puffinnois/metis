import { FavouriteMark } from '@/components/stats/FavouriteStar'
import { RowLogo } from '@/components/stats/RowLogo'
import { favouriteEdge } from '@/lib/stats/favourites'
import {
  headGroups,
  lineAbove,
  type StandingsLines,
  type StandingsTable
} from '@/lib/stats/standings'
import { cn } from '@/lib/utils'
import { linkRest } from '@/lib/linkRest'
import type { LeagueId } from '@shared/leagues'

/** Columns set in the heavier weight: the order the table is read by, and the margin. */
const STRONG = new Set(['PCT', 'DIFF'])

/**
 * A conference's or a division's standings (T1907, the Standings board): a card in the league's
 * radius, its head in two groups (what the league publishes, what Metis computes), the rank in the
 * league's display face, the leader filled in the accent, a logo before each name, and the playoff
 * and play-in lines where the season's format draws them.
 */
export function StandingsCard({
  table,
  head,
  headCells,
  columns,
  lines,
  league,
  leagueName,
  isFavourite,
  onOpen,
  minWidth
}: {
  table: StandingsTable
  /** The head's labels, `standingsHead`: what the groups are counted over. */
  head: readonly string[]
  /** The head as drawn, the metric heads with their cards. */
  headCells: React.ReactNode[]
  /** The grid's widths, `standingsColumns`. */
  columns: string
  lines: StandingsLines
  league: LeagueId
  leagueName: string
  isFavourite: (teamId: string) => boolean
  onOpen: (teamId: string) => void
  /** Wider than the window can show: the card scrolls. */
  minWidth: number
}): React.JSX.Element {
  const groups = headGroups(head)
  const grid = { gridTemplateColumns: columns }
  return (
    <div
      className="overflow-x-auto rounded-[var(--lg-radius)] border border-line bg-panel"
      role="table"
      aria-label={`${table.title} standings`}
    >
      <div className="font-mono text-[12px] tabular-nums" style={{ minWidth }}>
        <div
          aria-hidden="true"
          className="grid h-5 items-end gap-x-3 bg-panel-2 px-3 font-sans text-[10.5px] font-semibold tracking-[0.04em] text-fg-3"
          style={grid}
        >
          <span style={{ gridColumn: 'span 2' }} />
          <span
            className="border-b border-line-2 pb-0.5 text-center"
            style={{ gridColumn: `span ${groups.published}` }}
          >
            As the {leagueName} publishes them
          </span>
          {groups.metis > 0 && (
            <span
              className="ml-2 pb-0.5 text-center text-fg-2"
              style={{
                gridColumn: `span ${groups.metis}`,
                borderBottom: '2px solid var(--cobalt)'
              }}
            >
              Computed by Metis
            </span>
          )}
        </div>
        <div
          role="row"
          className="grid h-[30px] items-center gap-x-3 border-b border-line bg-panel-2 px-3 text-[11px] font-semibold text-fg-3"
          style={grid}
        >
          {headCells.map((h, i) => (
            <span
              key={i}
              role="columnheader"
              className={cn(
                i === 0 ? 'text-center font-sans' : i === 1 ? 'text-left font-sans' : 'text-right',
                i >= 2 + groups.published && 'text-fg-2',
                i === 2 + groups.published && 'pl-3.5'
              )}
            >
              {h}
            </span>
          ))}
        </div>
        {table.rows.map((r, idx) => {
          const leader = r.rank === '1'
          const line = lineAbove(idx, lines)
          return (
            <button
              key={r.key}
              type="button"
              role="row"
              title={`Open the ${r.name}`}
              {...linkRest({ kind: 'team', id: r.teamId, league })}
              data-name={r.name}
              onClick={() => onOpen(r.teamId)}
              className={cn(
                'grid h-[31px] w-full cursor-pointer items-center gap-x-3 px-3 text-left hover:bg-hover',
                favouriteEdge(isFavourite(r.teamId))
              )}
              style={{
                ...grid,
                borderTop:
                  idx === 0
                    ? undefined
                    : line === 'playoff'
                      ? '2px solid var(--cobalt)'
                      : line === 'playin'
                        ? '2px dashed var(--fg-3)'
                        : '1px solid var(--line-2)',
                ...(leader && {
                  backgroundImage:
                    'linear-gradient(color-mix(in oklab, var(--lg-accent-ink) var(--lg-leader-row), transparent), color-mix(in oklab, var(--lg-accent-ink) var(--lg-leader-row), transparent))'
                })
              }}
            >
              <span role="cell" className="flex justify-center">
                {r.rank && (
                  <span
                    className={cn(
                      'lg-skew lg-display inline-flex h-5 min-w-6 items-center justify-center rounded-[var(--lg-pill)] px-1 leading-none',
                      !leader && 'text-fg-2 shadow-[inset_0_0_0_1px_var(--line)]'
                    )}
                    style={{
                      fontSize: 'var(--lg-rank-figure)',
                      ...(leader && {
                        backgroundColor: 'var(--lg-accent)',
                        backgroundImage: 'var(--lg-gloss)',
                        color: 'var(--lg-on-accent)'
                      })
                    }}
                  >
                    <span className="lg-unskew">{r.rank}</span>
                  </span>
                )}
              </span>
              <span role="cell" className="flex min-w-0 items-center gap-[9px] font-sans">
                <RowLogo league={league} teamId={r.teamId} name={r.name} code={r.code} />
                <FavouriteMark kind="team" id={r.teamId} />
                <span
                  title={r.name}
                  className={cn(
                    'truncate text-[13px] text-fg',
                    leader ? 'font-bold' : 'font-medium'
                  )}
                >
                  {r.name}
                </span>
                {r.code && r.code !== r.name && (
                  <span className="flex-none text-[11px] text-fg-3">{r.code}</span>
                )}
              </span>
              {r.cells.map((c, i) => {
                const label = head[i + 2]
                const diff = label === 'DIFF'
                return (
                  <span
                    key={i}
                    role="cell"
                    className={cn(
                      'truncate text-right',
                      label === 'W' ? 'text-fg' : 'text-fg-2',
                      STRONG.has(label) && 'font-semibold',
                      diff && c.startsWith('+') && 'text-good',
                      diff && c.startsWith('−') && 'text-bad',
                      diff && c.startsWith('-') && 'text-bad',
                      i + 2 === 2 + groups.published && 'pl-3.5'
                    )}
                  >
                    {c}
                  </span>
                )
              })}
            </button>
          )
        })}
      </div>
    </div>
  )
}

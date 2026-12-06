import { Fragment, startTransition, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { MetricDoor } from '@/components/stats/Doorway'
import { DoorProvider, useDoors, type DoorActions } from '@/lib/stats/doorway'
import { BELOW_SAMPLE } from '@/lib/stats/pageTheme'
import { FavouriteStar } from '@/components/stats/FavouriteStar'
import { MetricHover, StabilityMark } from '@/components/stats/MetricCard'
import { PickButton } from '@/components/stats/Tray'
import { RowLogo } from '@/components/stats/RowLogo'
import { favouriteEdge, useFavourites } from '@/lib/stats/favourites'
import { amongWords, cellTitle, fmtStat, heatOf, type Heat } from '@/lib/stats/format'
import {
  bestFirst,
  columnGroups,
  ownQualifiers,
  qualifies,
  rowQualifies,
  type TabDef
} from '@/lib/stats/leaderboard'
import { rawLine } from '@/lib/stats/stability'
import { fmtZ, zTitle } from '@/lib/stats/zScores'
import { cn } from '@/lib/utils'
import type { LeagueId } from '@shared/leagues'
import type {
  LeaderboardBoard,
  MetricInfo,
  StatsResultColumn,
  StatsRow,
  StatsTeam
} from '@shared/stats/types'
import { onPress } from '@/lib/press'
import { linkRest } from '@/lib/linkRest'
import { useLeague } from '@/lib/stats/league'
import { useVirtualRows } from '@/lib/virtualRows'

// A shaded cell takes the full ink: the second ink falls under 4.5:1 on the deepest dark shades.
const HEAT: Record<Heat, string> = {
  h3: 'bg-h3 font-semibold text-fg',
  h2: 'bg-h2 text-fg',
  h1: 'bg-h1 text-fg',
  n: '',
  l1: 'bg-l1 text-fg',
  l2: 'bg-l2 text-fg',
  l3: 'bg-l3 font-semibold text-fg'
}

/** A cell's shade for its heat, the leaderboard's: other tables tinted on the same scale use it. */
export const HEAT_CELL: Readonly<Record<Heat, string>> = HEAT

/** The percentile legend, under the table. */
export function HeatLegend(): React.JSX.Element {
  const steps: [Heat, string][] = [
    ['l3', '≤10'],
    ['l2', '25'],
    ['l1', '40'],
    ['n', '50'],
    ['h1', '60'],
    ['h2', '75'],
    ['h3', '≥90']
  ]
  return (
    <div className="flex items-center gap-2">
      <span>Percentile</span>
      <div className="flex font-mono text-[10.5px] leading-none font-medium text-fg">
        {steps.map(([h, label]) => (
          <span
            key={h}
            className={cn(
              'w-[30px] py-1 text-center',
              HEAT[h],
              h === 'n' && 'shadow-[inset_0_0_0_1px_var(--line)]'
            )}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}

const arrow = (dir: 'asc' | 'desc'): string => (dir === 'asc' ? '▲' : '▼')

/** A row's height before it is measured: 31 px, as drawn. */
const ROW_PX = 31

/**
 * The leaderboard table: a sticky header in two rows (groups, labels) and a sticky identity column;
 * each value shaded by its percentile within the position, its hover saying the rank and sample; rows
 * below the qualifying sample greyed and marked NQ. With the league and its teams, each row draws its
 * team's logo before the name (T1907).
 *
 * Given the element it scrolls in, every row is listed but only those in view are drawn (T1909), with
 * the selected row and the focused one: up to 1,000 rows, no "Show more". A spacer row with no cells
 * stands in for the rows not drawn, so a step counting `tbody tr` with a `td` counts drawn rows; the
 * table's `aria-rowcount` gives them all.
 */
export function LeaderTable({
  rows,
  ranks,
  board,
  tab,
  columns,
  byId,
  selected,
  onSelect,
  onOpen,
  onSort,
  league,
  teams,
  scroller
}: {
  rows: StatsRow[]
  /**
   * Each row's rank, its place on the unfiltered board (`boardRows`), kept under a search or the
   * favourites filter; null shows none. Absent, the row's place in `rows`.
   */
  ranks?: readonly (number | null)[]
  board: LeaderboardBoard
  tab: TabDef
  /** The result's columns: why a metric has nothing in this scope, if it has not. */
  columns: StatsResultColumn[]
  byId: ReadonlyMap<string, MetricInfo>
  selected: string | null
  onSelect: (id: string) => void
  /** A name opens its dashboard. */
  onOpen?: (id: string) => void
  onSort: (by: string) => void
  /** The league on screen: with it, each row draws its team's logo. */
  league?: LeagueId
  /** The season's teams by code, for a player row's logo; a team row is its own. */
  teams?: ReadonlyMap<string, StatsTeam>
  /** The element the table scrolls in: with it, only the rows in view are drawn. */
  scroller?: React.RefObject<HTMLElement | null>
}): React.JSX.Element {
  const player = board.entity === 'player'
  const groups = columnGroups(board.columns, tab, byId, board.category ?? '')
  const resultCol = new Map(columns.map((c) => [c.id, c]))
  // A shrunk column ranks every row with a sample, the ones below the qualifier too.
  const shrunkCol = new Set(columns.filter((c) => c.shrunk).map((c) => c.id))
  // The NBA's leader statistics qualify by their own minimum alone, not the tab's qualifier.
  const own = ownQualifiers({ columns })
  const body = useRef<HTMLTableSectionElement | null>(null)
  // The selected row is always drawn, so it can be scrolled to however far down it is.
  useEffect(() => {
    body.current?.querySelector('tr[aria-selected="true"]')?.scrollIntoView?.({ block: 'center' })
  }, [selected])
  const none = useRef<HTMLElement | null>(null)
  const selectedAt = selected === null ? -1 : rows.findIndex((r) => r.id === selected)
  const virtual = useVirtualRows({
    count: rows.length,
    scroller: scroller ?? none,
    list: body,
    size: ROW_PX,
    keep: selectedAt >= 0 ? [selectedAt] : [],
    keys: rows.map((r) => r.id),
    enabled: scroller !== undefined
  })

  const nameSorted = board.sort.by === 'name'
  // The statistics' doorways on the heads (T1910). On the board itself the L door sorts this board by
  // its column, best first: unlike a press on the head, it never reverses a sort, so on the column
  // already sorted best first it changes nothing (the card closes). A metric not on the board opens
  // its own, in this board's mode.
  const outer = useDoors()
  const sortedBy = board.sort.by
  const sortedDir = board.sort.dir
  const doors = useMemo<DoorActions | null>(
    () =>
      outer && {
        ...outer,
        boardWords: 'Sort this board by',
        boardMode: board.mode,
        onBoard: (m) => {
          if (!board.columns.includes(m)) return outer.onBoard(m, board.mode)
          if (sortedBy === m && sortedDir === bestFirst(byId.get(m))) return
          startTransition(() => onSort(m))
        }
      },
    [outer, board.columns, board.mode, onSort, sortedBy, sortedDir, byId]
  )
  // One Tab stop for the head row, however many columns, so Tab never walks forty doors: while the
  // focus is in the row, the door it is on; else the sorted column's, else the first. The arrows,
  // Home and End walk the heads.
  const [roving, setRoving] = useState<string | null>(null)
  const tabStop =
    roving !== null && board.columns.includes(roving)
      ? roving
      : board.columns.includes(board.sort.by)
        ? board.sort.by
        : (board.columns[0] ?? null)
  const walkHeads = (e: React.KeyboardEvent<HTMLButtonElement>): void => {
    // Only the head's own keys, as press.ts reads a press: React bubbles a portal's events up the
    // components, and a doorway card lets keys with Ctrl, Alt or Cmd through. (The head's own card
    // hangs beside its trigger, not inside it, so today none reaches here; the rail's does.)
    if (!e.currentTarget.contains(e.target as Node)) return
    const all = [
      ...(e.currentTarget.closest('tr')?.querySelectorAll<HTMLButtonElement>('[data-head-door]') ??
        [])
    ]
    const at = all.indexOf(e.currentTarget)
    const to =
      e.key === 'ArrowRight'
        ? at + 1
        : e.key === 'ArrowLeft'
          ? at - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? all.length - 1
              : null
    if (to === null || at < 0) return
    e.preventDefault()
    const next = all[Math.max(0, Math.min(all.length - 1, to))]
    next?.focus({ preventScroll: true })
    // The head row scrolls with the door, the head clear of the sticky name column (its scroll margin).
    next?.closest('th')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  const sortKey = `${board.sort.by}:${board.sort.dir}`
  const favourites = useFavourites()
  const screenLeague = useLeague().id
  // A name's press opens its page and its rest reads it ahead: both want the press, so they share it.
  const nameLink = (
    id: string,
    open: () => void
  ): React.ButtonHTMLAttributes<HTMLButtonElement> & { 'data-link'?: string } => {
    const rest = linkRest({ kind: board.entity, id, league: league ?? screenLeague })
    const press = onPress<HTMLButtonElement>(open, { stop: true })
    return {
      'data-link': rest['data-link'],
      onPointerMove: rest.onPointerMove,
      onPointerLeave: rest.onPointerLeave,
      onPointerDown: (e) => {
        rest.onPointerDown()
        press.onPointerDown(e)
      },
      onClick: press.onClick
    }
  }
  return (
    // Two head rows before the body's: `aria-rowcount` and each row's `aria-rowindex` count them.
    <DoorProvider value={doors}>
      <table
        aria-rowcount={rows.length + 2}
        className="min-w-full border-separate border-spacing-0"
      >
        <thead>
          <tr aria-rowindex={1}>
            <th className="sticky top-0 left-0 z-[4] h-6 bg-panel" />
            <th className="sticky top-0 z-[3] h-6 bg-panel" />
            {groups.map((g, i) => (
              <th
                key={`${g.label}-${i}`}
                colSpan={g.span}
                className="sticky top-0 z-[3] h-6 bg-panel px-2 pb-[5px] text-left align-bottom text-[11px] leading-none font-medium tracking-[0.06em] whitespace-nowrap text-fg-3 uppercase shadow-[inset_1px_0_0_var(--line)]"
              >
                {g.label}
              </th>
            ))}
            <th className="sticky top-0 z-[2] w-full bg-panel" />
          </tr>
          <tr aria-rowindex={2}>
            <th className="sticky top-6 left-0 z-[4] h-7 border-b border-fg-3 bg-panel p-0 align-middle">
              <div
                className={cn(
                  'grid items-center gap-x-2 pr-2.5 pl-3 text-left font-mono text-[11px] leading-none font-medium text-fg-3',
                  player
                    ? 'w-[320px] grid-cols-[34px_minmax(0,1fr)_42px_28px]'
                    : 'w-[260px] grid-cols-[34px_minmax(0,1fr)]'
                )}
              >
                <span>#</span>
                <button
                  type="button"
                  {...onPress(() => onSort('name'))}
                  className={cn(
                    'cursor-pointer justify-self-start uppercase',
                    nameSorted ? 'font-semibold text-fg' : 'hover:text-fg'
                  )}
                >
                  {player ? 'Player' : 'Team'} {nameSorted && arrow(board.sort.dir)}
                </button>
                {player && <span>TEAM</span>}
                {player && <span>POS</span>}
              </div>
            </th>
            <th
              title="Games played"
              className="sticky top-6 z-[2] h-7 border-b border-fg-3 bg-panel px-2 text-right align-middle font-mono text-[11px] leading-none font-medium text-fg-2"
            >
              G
            </th>
            {board.columns.map((id) => {
              const info = byId.get(id)
              const on = board.sort.by === id
              const missing = resultCol.get(id)?.reason ?? null
              const label = info?.short ?? id
              const head = (
                <th
                  key={id}
                  data-metric-head={id}
                  // The column's own name, so a screen reader reads each cell's header as the column
                  // (and "shrunk"), not the doorway's name inside the head, which keeps its own.
                  aria-label={shrunkCol.has(id) ? `${label} shrunk` : label}
                  aria-sort={
                    on ? (board.sort.dir === 'asc' ? 'ascending' : 'descending') : undefined
                  }
                  {...onPress(() => onSort(id))}
                  className={cn(
                    'group/head sticky top-6 z-[2] h-7 cursor-pointer border-b border-fg-3 px-2 text-right align-middle font-mono text-[11px] leading-none whitespace-nowrap',
                    // Walked to by its door, the head stops clear of the sticky name column.
                    player ? 'scroll-ml-[320px]' : 'scroll-ml-[260px]',
                    // The sorted head's tint is translucent: painted over the panel, so the rows scrolling
                    // under the sticky header do not show through it.
                    on
                      ? 'bg-panel bg-[linear-gradient(var(--cobalt-soft),var(--cobalt-soft))] font-semibold text-cobalt'
                      : 'bg-panel font-medium text-fg-2 hover:text-fg',
                    missing && !on && 'text-fg-3 opacity-60'
                  )}
                >
                  <span className="inline-flex items-center gap-1">
                    {label}
                    {shrunkCol.has(id) && (
                      <span
                        title="Shrunk toward the league by its prior"
                        data-shrunk="true"
                        className="rounded-[3px] bg-cobalt-soft px-[3px] py-[1px] text-[9px] leading-none font-semibold text-cobalt"
                      >
                        <span aria-hidden="true">S</span>
                        <span className="sr-only">shrunk</span>
                      </span>
                    )}
                    {info && <StabilityMark info={info} />}
                    {on && <span className="text-[8px]">{arrow(board.sort.dir)}</span>}
                  </span>
                  {/* The statistic's doorway (T1910): the head's press sorts, so the card opens from its
                    own small control, shown on hover and on focus and reached by Tab. A press on it
                    is its own, never a sort. */}
                  {info && doors && (
                    <MetricDoor
                      info={info}
                      subject={null}
                      data-head-door={id}
                      tabIndex={id === tabStop ? 0 : -1}
                      onFocus={() => setRoving(id)}
                      // Leaving the row forgets the walk: the next Tab in lands on the sorted column.
                      onBlur={(e) => {
                        const to = e.relatedTarget as Element | null
                        if (!to?.closest('[data-head-door], [data-door-content]')) setRoving(null)
                      }}
                      onKeyDown={walkHeads}
                      closeKey={sortKey}
                      boundary={scroller?.current ?? null}
                      aria-label={`${info.label}: ways onward`}
                      className={cn(
                        // Over the head's own right padding (8 px): it takes no width and moves nothing.
                        'absolute top-1/2 right-0 inline-flex h-4 w-2 -translate-y-1/2 items-center justify-center rounded-[3px] text-fg-3 no-underline opacity-0 group-hover/head:opacity-100 hover:text-fg focus-visible:opacity-100'
                      )}
                    >
                      <ChevronDown className="size-2" aria-hidden="true" />
                    </MetricDoor>
                  )}
                </th>
              )
              return info ? (
                <MetricHover key={id} info={info} missing={missing}>
                  {head}
                </MetricHover>
              ) : (
                head
              )
            })}
            <th className="sticky top-6 z-[2] w-full border-b border-fg-3 bg-panel" />
          </tr>
        </thead>
        {/* The sticky head is 53 px (rows of 24 and 28, and the rule under them). A row's controls keep
          that much `scroll-margin-top`, so a row the browser scrolls to (Tab, a peek's Space) stops
          below the head, not under it. On the rows, not the scroller's padding: the head's own buttons
          are then never scrolled to, and Tab onto them leaves the board where it is. */}
        <tbody ref={body} {...virtual.focusProps} className="[&_button]:scroll-mt-[53px]">
          {virtual.rows.map(({ index: i, gap }) => {
            const r = rows[i]
            // The row's NQ: below the sorted metric's own minimum where it has the NBA's, else the tab's.
            const ok = rowQualifies(r, tab, board.sort.by, own)
            const tabOk = qualifies(r, tab)
            const isSel = r.id === selected
            const row = (
              <tr
                key={r.id}
                data-index={i}
                aria-rowindex={i + 3}
                ref={virtual.measure}
                aria-selected={isSel}
                {...onPress(() => onSelect(r.id))}
                className={cn(
                  'group/fav cursor-default',
                  isSel ? 'bg-sel' : 'bg-panel hover:bg-hover'
                )}
              >
                <td
                  className={cn(
                    'sticky left-0 z-[1] h-[30px] border-b border-line-2 bg-inherit p-0 align-middle',
                    // The gold edge on the first cell: a row cannot carry a shadow (T1601.2).
                    favouriteEdge(favourites.isFavourite(board.entity, r.id))
                  )}
                >
                  <div
                    className={cn(
                      'grid items-center gap-x-2 pr-2.5 pl-3',
                      player
                        ? 'w-[320px] grid-cols-[34px_minmax(0,1fr)_42px_28px]'
                        : 'w-[260px] grid-cols-[34px_minmax(0,1fr)]'
                    )}
                  >
                    <span className="font-mono text-[12px] leading-none text-fg-3">
                      {ranks ? (ranks[i] ?? '—') : i + 1}
                    </span>
                    <div className="flex min-w-0 items-center gap-1.5">
                      {/* Before the name, its room kept while hidden: no column moves (D49). */}
                      <FavouriteStar kind={board.entity} id={r.id} name={r.name} reveal />
                      {league &&
                        (player ? (
                          <RowLogo
                            league={league}
                            team={r.team ? teams?.get(r.team) : undefined}
                            name={r.team ?? ''}
                            code={r.team}
                          />
                        ) : (
                          <RowLogo league={league} teamId={r.id} name={r.name} code={r.team} />
                        ))}
                      {onOpen ? (
                        <button
                          type="button"
                          title={`Open ${r.name}’s dashboard`}
                          {...nameLink(r.id, () => onOpen(r.id))}
                          className="cursor-pointer truncate text-left text-[13px] leading-[1.1] font-medium hover:text-cobalt"
                        >
                          {r.name}
                        </button>
                      ) : (
                        <span
                          title={r.name}
                          className="truncate text-[13px] leading-[1.1] font-medium"
                        >
                          {r.name}
                        </span>
                      )}
                      {/* The row's pick for Compare (T1916), after the name, out of the Tab order. */}
                      <PickButton
                        entity={board.entity}
                        id={r.id}
                        name={r.name}
                        className="ml-auto"
                      />
                      {!ok && (
                        <span
                          title={r.noLine ? 'No games played in range' : BELOW_SAMPLE}
                          className="shrink-0 font-mono text-[10px] leading-none font-medium text-fg-3"
                        >
                          NQ
                        </span>
                      )}
                    </div>
                    {player && (
                      <span className="font-mono text-[12px] leading-none text-fg-2">{r.team}</span>
                    )}
                    {player && (
                      <span className="font-mono text-[11.5px] leading-none font-semibold text-fg-2">
                        {r.position}
                      </span>
                    )}
                  </div>
                </td>
                <td className="border-b border-line-2 px-2 text-right font-mono text-[12.5px] leading-[30px] text-fg-2">
                  {r.games}
                </td>
                {board.columns.map((id) => {
                  const v = r.values[id]
                  const info = byId.get(id)
                  if (!v || !info) {
                    return (
                      <td key={id} className="border-b border-line-2 px-2 text-right text-fg-3">
                        —
                      </td>
                    )
                  }
                  const shrunk = shrunkCol.has(id)
                  const cellOk = own.has(id) ? v.qualified : tabOk
                  const ranked = shrunk || (cellOk && v.qualified)
                  // A metric with no percentile by design is not shaded (`MetricDef.unranked`).
                  const heat = ranked && !info.unranked ? heatOf(v.percentile, info.direction) : 'n'
                  const reason = resultCol.get(id)?.reason
                  const raw = shrunk ? rawLine(v, info) : null
                  const z = board.zScores === true
                  const title = [
                    reason ?? cellTitle(v, info, player ? r.position : null),
                    ...(z && v.value !== null && !reason
                      ? [
                          zTitle(v.z, amongWords(player ? r.position : null, 'teams'), (x) =>
                            fmtStat(x, info, board.mode)
                          )
                        ]
                      : [])
                  ].join('\n')
                  return (
                    <td
                      key={id}
                      title={raw ? `${raw}\n${title}` : title}
                      className="border-b border-line-2 p-0 text-right align-middle font-mono text-[12.5px] leading-[30px] whitespace-nowrap"
                    >
                      <div
                        className={cn(
                          'px-2',
                          HEAT[heat],
                          ((!cellOk && !shrunk) || v.value === null) && 'text-fg-3'
                        )}
                      >
                        {z ? fmtZ(v.z?.score) : fmtStat(v.value, info, board.mode)}
                      </div>
                    </td>
                  )
                })}
                <td className="border-b border-line-2" />
              </tr>
            )
            // One shape whether or not a spacer goes before it, so the row is never mounted again (and a
            // focused row keeps the focus) when the rows skipped before it change.
            return (
              <Fragment key={r.id}>
                {gap > 0 && <Spacer px={gap} />}
                {row}
              </Fragment>
            )
          })}
          {virtual.after > 0 && <Spacer px={virtual.after} />}
        </tbody>
      </table>
    </DoorProvider>
  )
}

/** The room of rows not drawn: a row with no cells, so nothing reads it as one of the board's. */
function Spacer({ px }: { px: number }): React.JSX.Element {
  return <tr aria-hidden="true" data-spacer="" style={{ height: px }} />
}

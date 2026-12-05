import { useId } from 'react'
import { FavouriteName } from '@/components/stats/FavouriteStar'
import { FAV_GUTTER_EDGE, useFavourites } from '@/lib/stats/favourites'
import { cn } from '@/lib/utils'
import { onPress } from '@/lib/press'
import { linkRest, type LinkTarget } from '@/lib/linkRest'

/** The dashboards' small pieces: loading lines, section heads, mono tables. */

export function Loading({ error }: { error?: string | null }): React.JSX.Element {
  return error ? (
    <div className="py-12 text-center text-[13px] text-bad">{error}</div>
  ) : (
    <div className="py-12 text-center text-[13px] text-fg-3">Loading…</div>
  )
}

export function SectionHead({ title, note }: { title: string; note?: string }): React.JSX.Element {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="m-0 text-[15px] leading-none font-semibold tracking-[-0.01em]">{title}</h2>
      {note && <span className="text-[12px] leading-none text-fg-3">{note}</span>}
    </div>
  )
}

export interface MiniRow {
  key: string
  cells: React.ReactNode[]
  /** Makes the whole row a button: a game, or a player. */
  onOpen?: () => void
  /** The page `onOpen` opens, for the pointer resting on the row (T1909). */
  link?: LinkTarget | null
  /** The subject's name, for a row that is a link: the peek and C read it, not the row's figures. */
  name?: string
  title?: string
  /** A total under the rows. */
  strong?: boolean
  /** Its text runs on over the empty cells after it instead of being cut: a season missed whole. */
  spill?: boolean
  /** A favourite player or team: the gold edge on its left (T1601.2). */
  favourite?: boolean
  /**
   * A control beside the row's button, not inside it (a button cannot hold another): the row's pick for
   * Compare (T1916), laid over the room its first cell keeps at its start.
   */
  pick?: React.ReactNode
}

/** The gutter a small table keeps on its left for a favourite's edge, in px. */
const GUTTER = 8

/**
 * The box a small table scrolls in when it is wider than the window: the same gutter, inside the
 * scroll box, so the edge is not cut off. Every scroll box around a `MiniTable` uses it.
 */
export const TABLE_SCROLL = '-ml-2 overflow-x-auto pl-2'

/** A small mono table: a header under a rule, then rows. Numbers align right. */
export function MiniTable({
  columns,
  head,
  rows,
  left = [],
  label,
  minWidth
}: {
  columns: string
  head: React.ReactNode[]
  rows: MiniRow[]
  /** Columns read left to right (text); the first always is. */
  left?: number[]
  /** For screen readers, and how a check finds the table. */
  label?: string
  /** Wider than the window can show: its parent scrolls. */
  minWidth?: number
}): React.JSX.Element {
  const align = (i: number): string => (i === 0 || left.includes(i) ? 'text-left' : 'text-right')
  const uid = useId()
  return (
    <div
      // An 8 px gutter on the left, taken back by the margin so no cell moves: a favourite's edge is
      // drawn there, clear of the first cell (T1601.2). The width the columns had is kept.
      className="-ml-2 flex flex-col pl-2 font-mono text-[12.5px] tabular-nums"
      style={minWidth ? { minWidth: minWidth + GUTTER } : undefined}
      role="table"
      aria-label={label}
    >
      <div
        role="row"
        className="grid h-7 items-end gap-x-3 border-b border-fg-3 pb-[7px] text-[11px] text-fg-3"
        style={{ gridTemplateColumns: columns }}
      >
        {head.map((h, i) => (
          <span key={i} role="columnheader" className={cn(align(i), i === 0 && 'font-sans')}>
            {h}
          </span>
        ))}
      </div>
      {rows.map((r) => {
        const style = cn(
          'grid h-[34px] items-center gap-x-3 border-b border-line-2',
          r.strong && 'border-t border-fg-3 font-semibold',
          r.favourite && FAV_GUTTER_EDGE
        )
        const cells = r.cells.map((c, i) => (
          <span
            key={i}
            role="cell"
            className={cn('min-w-0', r.spill ? 'overflow-visible' : 'truncate', align(i))}
          >
            {c}
          </span>
        ))
        const row = r.onOpen ? (
          <button
            key={r.key}
            type="button"
            role="row"
            title={r.title}
            {...linkRest(r.link ?? null)}
            data-name={r.link ? r.name : undefined}
            // The row's pick sits beside its button (a button cannot hold another), owned by the row
            // so a screen reader finds it in the row.
            aria-owns={r.pick ? `${uid}-pick-${r.key}` : undefined}
            onClick={r.onOpen}
            className={cn(style, 'w-full cursor-pointer text-left hover:bg-hover')}
            style={{ gridTemplateColumns: columns }}
          >
            {cells}
          </button>
        ) : (
          <div
            key={r.key}
            role="row"
            title={r.title}
            className={style}
            style={{ gridTemplateColumns: columns }}
          >
            {cells}
          </div>
        )
        return r.pick ? (
          <div key={r.key} className="group/fav relative">
            {row}
            <span
              id={`${uid}-pick-${r.key}`}
              className="absolute top-1/2 left-0 flex -translate-y-1/2"
            >
              {r.pick}
            </span>
          </div>
        ) : (
          row
        )
      })}
    </div>
  )
}

export function NavButton({
  title,
  onClick,
  disabled,
  children
}: {
  title: string
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className="flex size-[26px] cursor-pointer items-center justify-center rounded-[6px] border border-line bg-panel text-fg-2 hover:bg-hover hover:text-fg disabled:cursor-default disabled:opacity-40"
    >
      {children}
    </button>
  )
}

/** A won, lost or unplayed game's result, as a soft chip. */
export function ResultChip({
  result,
  score
}: {
  result: 'W' | 'L' | null
  score: string | null
}): React.JSX.Element {
  return score ? (
    <span
      className={cn(
        'rounded-[4px] px-[5px] py-0.5 text-[11px] font-semibold whitespace-nowrap',
        result === 'W' && 'bg-good-s text-good',
        result === 'L' && 'bg-bad-s text-bad'
      )}
    >
      {score}
    </span>
  ) : (
    <span className="text-[11.5px] text-fg-3">—</span>
  )
}

/** A player's initials in a circle: Metis fetches no photos, so nothing here calls out. */
export function Initials({ name, size = 64 }: { name: string; size?: number }): React.JSX.Element {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return (
    <div
      role="img"
      aria-label={name}
      className="flex shrink-0 items-center justify-center rounded-full bg-panel-2 font-semibold text-fg-3 shadow-[0_0_0_1px_var(--line)]"
      style={{ width: size, height: size, fontSize: size * 0.34 }}
    >
      {letters}
    </div>
  )
}

/** A tab row, as on the leaderboards. */
export function TabRow<T extends string>({
  label,
  tabs,
  value,
  onChange,
  children
}: {
  label: string
  tabs: { id: T; label: string }[]
  value: T
  onChange: (tab: T) => void
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex items-end justify-between gap-4 border-b border-line">
      <div
        role="tablist"
        aria-label={label}
        className="flex min-w-0 gap-[22px] overflow-x-auto [scrollbar-width:none]"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === value}
            {...onPress(() => onChange(t.id))}
            className={cn(
              'h-8 cursor-pointer text-[13.5px] leading-none whitespace-nowrap',
              t.id === value
                ? 'font-semibold text-fg shadow-[inset_0_-2px_0_var(--fg)]'
                : 'font-medium text-fg-3 hover:text-fg'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {children}
    </div>
  )
}

/** Caveats under a table: what the answer depends on. */
export function Notes({ notes }: { notes: string[] }): React.JSX.Element | null {
  if (!notes.length) return null
  return (
    <div className="flex flex-col gap-1 text-[12px] text-fg-3">
      {notes.map((n) => (
        <div key={n}>{n}</div>
      ))}
    </div>
  )
}

/** The Splits tabs' tables: a titled table per group, its rule under the title when it has one. */
export function SplitTables({
  groups,
  head
}: {
  groups: {
    title: string
    note?: string
    rows: { key: string; label: string; games: string; cells: string[]; team?: string }[]
  }[]
  head: React.ReactNode[]
}): React.JSX.Element {
  const favourites = useFavourites()
  const columns = `minmax(150px,1.4fr) 36px ${head.map(() => 'minmax(52px,1fr)').join(' ')}`
  return (
    <>
      {groups.map((g) => (
        <section key={g.title} className="flex flex-col gap-1.5">
          <h3 className="m-0 text-[12.5px] leading-none font-semibold text-fg-2">{g.title}</h3>
          {g.note && <div className="text-[12px] text-fg-3">{g.note}</div>}
          <div className={TABLE_SCROLL}>
            <MiniTable
              label={g.title}
              columns={columns}
              minWidth={970}
              head={['Split', 'G', ...head]}
              rows={g.rows.map((r) => ({
                key: r.key,
                // A row by opponent is a team: a favourite one is edged and marked (T1601.2).
                favourite: r.team !== undefined && favourites.isFavourite('team', r.team),
                cells: [
                  <FavouriteName
                    key="l"
                    kind="team"
                    id={r.team}
                    className="font-sans text-[13px] font-medium"
                  >
                    {r.label}
                  </FavouriteName>,
                  <span key="g" className="text-fg-2">
                    {r.games}
                  </span>,
                  ...r.cells
                ]
              }))}
            />
          </div>
        </section>
      ))}
    </>
  )
}

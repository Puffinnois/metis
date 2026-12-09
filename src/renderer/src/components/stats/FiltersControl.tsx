import { useEffect, useMemo, useState } from 'react'
import { Popover } from 'radix-ui'
import { Filter, X } from 'lucide-react'
import { StatsButton, StatsSelect } from '@/components/stats/controls'
import {
  conditionId,
  conditionKey,
  conditionText,
  filterGroups,
  fromShown,
  isComplete,
  itemKey,
  itemsByKey,
  MAX_FILTERS,
  newCondition,
  OP_WORDS,
  OPS_BY_TYPE,
  shownValue,
  toShown,
  valuesShown,
  type FilterItem
} from '@/lib/stats/filters'
import { api } from '@/lib/api'
import { ATTRIBUTE_VALUES_MAX } from '@shared/stats/attributes'
import { currentLeague } from '@/lib/stats/league'
import { cn } from '@/lib/utils'
import type {
  BoardMode,
  FilterOp,
  MetricInfo,
  StatsAttributeValue,
  StatsFilter
} from '@shared/stats/types'

/**
 * The Filters control of a leaderboard (T1701.2, D51): a button that opens the conditions, each
 * editable, and below them every attribute and metric the board can be filtered on, grouped and
 * searchable. An attribute the league does not have is listed, greyed, with its reason. Its own
 * component, beside the column picker, so either can change without the other.
 */
export function FiltersControl({
  items,
  filters,
  byId,
  mode,
  seasons,
  align = 'end',
  onChange,
  open,
  onOpenChange,
  onCloseAutoFocus,
  trigger,
  boardPanel = false
}: {
  /** Where the panel opens: the board's toolbar is at the right, the chart's at the left. */
  align?: 'start' | 'end'
  items: readonly FilterItem[]
  filters: readonly StatsFilter[]
  byId: ReadonlyMap<string, MetricInfo>
  mode: BoardMode
  /** The seasons in scope: the value lists are the values held in them. */
  seasons: readonly number[]
  onChange: (filters: StatsFilter[]) => void
  /** Held by the caller, so a condition's chip can open the panel too (the board's line, T1915). */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Where focus goes as the panel closes, when not back to its trigger (a condition's words). */
  onCloseAutoFocus?: (e: Event) => void
  /** The button that opens it, where not the toolbar's Filters button: a button that takes a ref. */
  trigger?: React.ReactElement
  /**
   * The panel is the full leaderboard's, whose Ctrl+Z it leaves alone (D59): the chart's and the rail's
   * panels have no undo of their own, and the key there is not for the page beneath.
   */
  boardPanel?: boolean
}): React.JSX.Element {
  const [search, setSearch] = useState('')
  const itemOf = useMemo(() => itemsByKey(items), [items])
  const groups = useMemo(() => filterGroups(items, search), [items, search])
  const full = filters.length >= MAX_FILTERS
  const set = (i: number, f: StatsFilter): void =>
    onChange(filters.map((x, j) => (j === i ? f : x)))
  const remove = (i: number): void => onChange(filters.filter((_, j) => j !== i))
  const finished = filters.filter(isComplete).length

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        {trigger ?? (
          <StatsButton title="Filter the rows by who they are or what they did">
            <Filter className="size-3.5" />
            Filters
            {filters.length > 0 && (
              <span className="font-mono text-[11px] text-fg-3" data-filter-count="">
                {finished}
              </span>
            )}
          </StatsButton>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={6}
          collisionPadding={12}
          aria-label="Filters"
          onCloseAutoFocus={onCloseAutoFocus}
          // Part of the board where it is the board's (T1915): Ctrl+Z inside undoes the board.
          data-board-panel={boardPanel ? '' : undefined}
          className="z-50 flex max-h-[min(620px,var(--radix-popover-content-available-height))] w-[420px] flex-col rounded-[10px] bg-panel shadow-[0_0_0_1px_var(--line),0_10px_28px_rgba(0,0,0,0.18)]"
        >
          {filters.length > 0 && (
            <div className="flex max-h-[45%] shrink-0 flex-col gap-2 overflow-auto border-b border-line-2 p-2.5">
              {filters.map((f, i) => (
                <ConditionEditor
                  key={`${conditionId(f)}-${i}`}
                  filter={f}
                  item={itemOf.get(conditionKey(f))}
                  metric={f.metric ? byId.get(f.metric) : undefined}
                  mode={mode}
                  seasons={seasons}
                  onChange={(next) => set(i, next)}
                  onRemove={() => remove(i)}
                />
              ))}
              <button
                type="button"
                onClick={() => onChange([])}
                className="h-6 cursor-pointer self-end rounded-[6px] px-2 text-[12px] font-medium text-fg-2 hover:bg-hover hover:text-fg"
              >
                Clear all
              </button>
            </div>
          )}
          <div className="border-b border-line-2 p-2.5">
            <input
              // eslint-disable-next-line jsx-a11y/no-autofocus -- The user just opened this panel to search it, so the search takes the focus.
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search attributes and statistics"
              aria-label="Search filters"
              className="h-7 w-full rounded-[6px] border border-line bg-panel px-2 text-[12.5px] text-fg outline-none"
            />
          </div>
          <div className="min-h-0 flex-1 overflow-auto py-1">
            {groups.map(({ group, items: list }) => (
              <div key={group}>
                <div className="sticky top-0 bg-panel px-3 pt-2 pb-1 text-[11px] font-medium tracking-[0.06em] text-fg-3 uppercase">
                  {group}
                </div>
                {list.map((item) =>
                  item.reason !== null ? (
                    // Not in this league: the registry's reason under the label, as a metric's gap
                    // gives its reason, so it is read without a hover.
                    <div
                      key={itemKey(item)}
                      data-filter-item={item.id}
                      data-unavailable=""
                      title={item.description}
                      className="flex flex-col px-3 py-1 text-[12.5px] text-fg-3"
                    >
                      <span className="truncate">{item.label}</span>
                      {item.byline && (
                        <span className="text-[11px] leading-snug">{item.byline}</span>
                      )}
                      <span className="text-[11px] leading-snug">{item.reason}</span>
                    </div>
                  ) : (
                    <button
                      key={itemKey(item)}
                      type="button"
                      disabled={full}
                      title={item.description}
                      data-filter-item={item.id}
                      onClick={() => {
                        onChange([...filters, newCondition(item)])
                        setSearch('')
                      }}
                      className={cn(
                        'flex w-full cursor-pointer items-baseline gap-2 px-3 py-1 text-left text-[12.5px] hover:bg-hover disabled:cursor-default disabled:hover:bg-transparent',
                        'text-fg'
                      )}
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate">{item.label}</span>
                        {item.byline && (
                          <span className="truncate text-[11px] text-fg-3" data-byline="">
                            {item.byline}
                          </span>
                        )}
                      </span>
                      <span className="ml-auto shrink-0 truncate text-[11px] text-fg-3">
                        {item.subgroup ?? ''}
                      </span>
                    </button>
                  )
                )}
              </div>
            ))}
            {groups.length === 0 && (
              <div className="px-3 py-6 text-center text-[12.5px] text-fg-3">Nothing matches.</div>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** One condition: its operator and its value, in the board's units. */
function ConditionEditor({
  filter,
  item,
  metric,
  mode,
  seasons,
  onChange,
  onRemove
}: {
  filter: StatsFilter
  item: FilterItem | undefined
  metric: MetricInfo | undefined
  mode: BoardMode
  seasons: readonly number[]
  onChange: (f: StatsFilter) => void
  onRemove: () => void
}): React.JSX.Element {
  const type = item?.type ?? 'number'
  const ops = OPS_BY_TYPE[type]
  const setOp = (op: FilterOp): void => {
    const keep = ['atLeast', 'atMost'].includes(op) && ['atLeast', 'atMost'].includes(filter.op)
    const base = filter.attribute ? { attribute: filter.attribute } : { metric: filter.metric }
    onChange({
      ...base,
      op,
      ...(keep && filter.value !== undefined ? { value: filter.value } : {})
    })
  }
  const setValue = (value: StatsFilter['value'] | undefined): void => {
    const base = filter.attribute ? { attribute: filter.attribute } : { metric: filter.metric }
    onChange({ ...base, op: filter.op, ...(value !== undefined ? { value } : {}) })
  }
  return (
    <div
      className={cn(
        'flex flex-col gap-1.5 rounded-[8px] border p-2',
        isComplete(filter) ? 'border-line' : 'border-dashed border-line'
      )}
      data-condition={conditionId(filter)}
    >
      <div className="flex items-center gap-2">
        <span className="truncate text-[12.5px] font-semibold text-fg">
          {item?.label ?? conditionId(filter)}
        </span>
        {item?.byline && <span className="truncate text-[11px] text-fg-3">{item.byline}</span>}
        {item?.reason && <span className="truncate text-[11px] text-bad">{item.reason}</span>}
        <button
          type="button"
          aria-label={`Remove the filter on ${item?.label ?? conditionId(filter)}`}
          onClick={onRemove}
          className="ml-auto flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-[5px] text-fg-3 hover:bg-hover hover:text-fg"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <StatsSelect
          title={`How ${item?.label ?? 'it'} compares`}
          value={filter.op}
          options={ops.map((op) => ({ value: op, label: OP_WORDS[op] }))}
          onChange={setOp}
          className="h-6 text-[12px]"
        />
        {item && <ValueInput filter={filter} item={item} seasons={seasons} onValue={setValue} />}
      </div>
      <div className="text-[11.5px] text-fg-3">{conditionText(filter, item, metric, mode)}</div>
    </div>
  )
}

const inputClass =
  'h-6 w-[88px] rounded-[5px] border border-line bg-panel px-1.5 font-mono text-[12px] text-fg outline-none'

/** The value an operator needs: a number or two, a date or two, texts, the enumeration's values. */
function ValueInput({
  filter,
  item,
  seasons,
  onValue
}: {
  filter: StatsFilter
  item: FilterItem
  seasons: readonly number[]
  onValue: (value: StatsFilter['value'] | undefined) => void
}): React.JSX.Element | null {
  const v = filter.value as unknown
  const shownNumber = (x: unknown): string =>
    typeof x === 'number' ? String(toShown(x, item)) : ''
  // What is typed, kept as typed until it reads: a half-typed range is not yet a condition.
  const [lo, setLo] = useState(
    Array.isArray(v)
      ? shownOf(v[0], item)
      : typeof v === 'number' || typeof v === 'string'
        ? shownOf(v, item)
        : ''
  )
  const [hi, setHi] = useState(Array.isArray(v) ? shownOf(v[1], item) : '')
  const [words, setWords] = useState(
    Array.isArray(v) ? (v as string[]).join(', ') : typeof v === 'string' ? v : ''
  )
  const date = item.type === 'date'
  const parse = (text: string): number | string | undefined => {
    if (date) return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : undefined
    const n = Number(text.replace(',', '.'))
    return text.trim() !== '' && Number.isFinite(n) ? fromShown(n, item) : undefined
  }
  const unit = item.points ? 'pts' : item.unit === 'pct' ? '%' : null
  switch (filter.op) {
    case 'atLeast':
    case 'atMost':
      return (
        <Bound
          text={lo || shownNumber(v)}
          date={date}
          unit={unit}
          label={item.label}
          onText={(t) => {
            setLo(t)
            onValue(parse(t) as number | string | undefined)
          }}
        />
      )
    case 'between': {
      const both = (a: string, b: string): void => {
        const x = parse(a)
        const y = parse(b)
        onValue(
          x !== undefined && y !== undefined && typeof x === typeof y
            ? ([x, y] as [number, number] | [string, string])
            : undefined
        )
      }
      return (
        <>
          <Bound
            text={lo}
            date={date}
            unit={null}
            label={`${item.label}, from`}
            onText={(t) => {
              setLo(t)
              both(t, hi)
            }}
          />
          <span className="text-[12px] text-fg-3">to</span>
          <Bound
            text={hi}
            date={date}
            unit={unit}
            label={`${item.label}, to`}
            onText={(t) => {
              setHi(t)
              both(lo, t)
            }}
          />
        </>
      )
    }
    case 'anyOf':
    case 'noneOf':
      if (item.values) {
        const chosen = new Set(Array.isArray(v) ? (v as string[]) : [])
        return (
          <div className="flex flex-wrap gap-1">
            {item.values.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={chosen.has(value)}
                onClick={() => {
                  const next = chosen.has(value)
                    ? [...chosen].filter((x) => x !== value)
                    : [...chosen, value]
                  onValue(next.length > 0 ? next : undefined)
                }}
                className={cn(
                  'h-6 cursor-pointer rounded-[5px] border px-1.5 text-[12px]',
                  chosen.has(value)
                    ? 'border-cobalt bg-cobalt text-on-cobalt'
                    : 'border-line bg-panel text-fg-2 hover:text-fg'
                )}
              >
                {shownValue(item, value)}
              </button>
            ))}
          </div>
        )
      }
      return (
        <ValuePicker
          item={item}
          seasons={seasons}
          chosen={Array.isArray(v) ? (v as string[]) : []}
          onChosen={(list) => onValue(list.length > 0 ? list : undefined)}
        />
      )
    case 'contains':
      return (
        <input
          value={words}
          aria-label={`${item.label}, text`}
          onChange={(e) => {
            setWords(e.target.value)
            onValue(e.target.value.trim() ? e.target.value : undefined)
          }}
          className={cn(inputClass, 'w-[220px] font-sans')}
        />
      )
    default:
      return null
  }
}

/** A value as the input first shows it: a number in the board's units, a date as written. */
function shownOf(x: unknown, item: FilterItem): string {
  if (typeof x === 'number') return String(toShown(x, item))
  return typeof x === 'string' ? x : ''
}

function Bound({
  text,
  date,
  unit,
  label,
  onText
}: {
  text: string
  date: boolean
  unit: string | null
  label: string
  onText: (text: string) => void
}): React.JSX.Element {
  return (
    <span className="flex items-center gap-1">
      <input
        type={date ? 'date' : 'text'}
        inputMode={date ? undefined : 'decimal'}
        value={text}
        aria-label={label}
        onChange={(e) => onText(e.target.value)}
        className={cn(inputClass, date && 'w-[130px]')}
      />
      {unit && <span className="text-[12px] text-fg-3">{unit}</span>}
    </span>
  )
}

/**
 * The board's conditions as chips under its toolbar: each in words, an unfinished one dashed, and a
 * button to remove it.
 */
export function FilterChips({
  filters,
  items,
  byId,
  mode,
  onChange
}: {
  filters: readonly StatsFilter[]
  items: readonly FilterItem[]
  byId: ReadonlyMap<string, MetricInfo>
  mode: BoardMode
  onChange: (filters: StatsFilter[]) => void
}): React.JSX.Element | null {
  const itemOf = useMemo(() => itemsByKey(items), [items])
  if (filters.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
      {filters.map((f, i) => {
        const item = itemOf.get(conditionKey(f))
        const text = conditionText(f, item, f.metric ? byId.get(f.metric) : undefined, mode)
        const off = !isComplete(f) || item?.reason
        return (
          <span
            key={`${conditionId(f)}-${i}`}
            data-chip={conditionId(f)}
            title={item?.reason ?? text}
            className={cn(
              // Never wider than its row: in the player rail a long condition is cut, whole on hover.
              'flex h-6 max-w-full min-w-0 items-center gap-1 rounded-full border pr-1 pl-2.5 text-[12px]',
              off ? 'border-dashed border-line text-fg-3' : 'border-line bg-panel text-fg'
            )}
          >
            <span className="min-w-0 truncate">{text}</span>
            <button
              type="button"
              aria-label={`Remove ${text}`}
              onClick={() => onChange(filters.filter((_, j) => j !== i))}
              className="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-3 hover:bg-hover hover:text-fg"
            >
              <X className="size-3" />
            </button>
          </span>
        )
      })}
    </div>
  )
}

/**
 * The values an attribute holds in the seasons in scope, read once a league, attribute and seasons
 * (a small read through the worker, `attributeValues`); a failed read is not kept, so the next asks
 * again.
 */
const valueReads = new Map<string, Promise<StatsAttributeValue[]>>()
function readValues(attribute: string, seasons: readonly number[]): Promise<StatsAttributeValue[]> {
  const league = currentLeague().id
  const key = `${league}|${attribute}|${[...seasons].sort((a, b) => a - b).join(',')}`
  let read = valueReads.get(key)
  if (!read) {
    read = api.stats.attributeValues(league, attribute, [...seasons]).catch((err: unknown) => {
      valueReads.delete(key)
      throw err
    })
    valueReads.set(key, read)
  }
  return read
}

/**
 * "Any of" and "none of" on a text attribute: the values the league holds in scope, most held first,
 * searchable, each with how many rows hold it; the chosen ones first. A reader picks a country or a
 * school rather than spelling it.
 */
function ValuePicker({
  item,
  seasons,
  chosen,
  onChosen
}: {
  item: FilterItem
  seasons: readonly number[]
  chosen: readonly string[]
  onChosen: (values: string[]) => void
}): React.JSX.Element {
  // The list read for this attribute and these seasons; another's reads as not read yet.
  const [read, setRead] = useState<{ key: string; values: StatsAttributeValue[] } | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const seasonKey = seasons.join(',')
  const key = `${item.id}|${seasonKey}`
  useEffect(() => {
    let live = true
    readValues(item.id, seasonKey.split(',').map(Number))
      .then((list) => live && setRead({ key: `${item.id}|${seasonKey}`, values: list }))
      .catch((err: unknown) => live && setFailed(err instanceof Error ? err.message : String(err)))
    return () => {
      live = false
    }
  }, [item.id, seasonKey])
  const values = read && read.key === key ? read.values : null
  const shown = valuesShown(values ?? [], chosen, search)
  const toggle = (value: string): void =>
    onChosen(chosen.includes(value) ? chosen.filter((x) => x !== value) : [...chosen, value])
  return (
    <div className="flex w-full flex-col gap-1" data-value-picker={item.id}>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={
          values ? `Search ${values.length.toLocaleString('en-US')} values` : 'Reading the values…'
        }
        aria-label={`${item.label}, search values`}
        className={cn(inputClass, 'w-full font-sans')}
      />
      <div className="max-h-[150px] overflow-auto rounded-[5px] border border-line-2">
        {failed && <div className="px-2 py-1.5 text-[12px] text-bad">{failed}</div>}
        {values && values.length === 0 && (
          <div className="px-2 py-1.5 text-[12px] text-fg-3">No values in these seasons.</div>
        )}
        {values && values.length >= ATTRIBUTE_VALUES_MAX && (
          <div className="px-2 py-1 text-[11.5px] text-fg-3">
            The {ATTRIBUTE_VALUES_MAX.toLocaleString('en-US')} most held; “contains” finds any.
          </div>
        )}
        {shown.map((x) => (
          <button
            key={x.value}
            type="button"
            aria-pressed={x.chosen}
            onClick={() => toggle(x.value)}
            className="flex w-full cursor-pointer items-center gap-2 px-2 py-[3px] text-left text-[12px] hover:bg-hover"
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-3 shrink-0 items-center justify-center rounded-[3px] border text-[9px] leading-none',
                x.chosen ? 'border-cobalt bg-cobalt text-on-cobalt' : 'border-line'
              )}
            >
              {x.chosen ? '✓' : ''}
            </span>
            <span className="truncate text-fg">{shownValue(item, x.value)}</span>
            {x.rows !== null && (
              <span className="ml-auto shrink-0 font-mono text-[11px] text-fg-3">
                {x.rows.toLocaleString('en-US')}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}

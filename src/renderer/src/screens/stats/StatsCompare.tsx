import { useEffect, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { ColumnPicker } from '@/components/stats/ColumnPicker'
import { CheckToggle, Segmented, StatsSelect } from '@/components/stats/controls'
import { FavouriteMark, FavouriteName } from '@/components/stats/FavouriteStar'
import { MetricHover, StabilityMark } from '@/components/stats/MetricCard'
import { Loading, Notes } from '@/components/stats/parts'
import { ScopeBar } from '@/components/stats/ScopeBar'
import { PercentileBar } from '@/components/stats/StatLines'
import {
  addCategory,
  candidatesQuery,
  compareColumns,
  compareQuery,
  compareScopeLabel,
  compareTab,
  compareView,
  defaultColumns,
  fillSlots,
  leaders,
  NO_SLOTS,
  noPicks,
  playerCandidates,
  poolNote,
  rangeNote,
  rankedResult,
  searchCandidates,
  setColumns,
  setEntity,
  setSlot,
  slotCard,
  spanOptions,
  spanSeasons,
  teamCandidates,
  type Candidate,
  type CompareRow,
  type CompareState,
  compareGroupReasons
} from '@/lib/stats/compare'
import { dashboardModes } from '@/lib/stats/dashboard'
import { GroupReasons } from '@/components/stats/StatLines'
import { unsaid } from '@/lib/stats/pageTheme'
import { boardCategories } from '@/lib/stats/categoryViews'
import type { StatsScope } from '@/lib/stats/scope'
import { useTray } from '@/lib/stats/useTray'
import { usePlayerInfo, useStatsQuery, type StatsData } from '@/lib/stats/useStats'
import { TeamChooser } from '@/components/stats/TeamChooser'
import { teamChoices } from '@/lib/stats/teamSearch'
import { Z_SCORE_HELP } from '@/lib/stats/zScores'
import { cn } from '@/lib/utils'
import { linkRest } from '@/lib/linkRest'
import { useLeague } from '@/lib/stats/league'
import type { Entity, StatsResult } from '@shared/stats/types'

/** A comparison is about these three: never another set's numbers while their own load. */
const FRESH = { keepLast: false }
const GRID = 'grid grid-cols-[minmax(170px,220px)_repeat(3,minmax(0,1fr))] gap-x-4'
/** Said once, beside the leaders Compare shows before the reader has picked anyone (T1916). */
const EXAMPLE_NOTE =
  "The league's leaders, as a start. Pick your own with C on any row, or change a card here."
/** Over several seasons there are no leaders to start from (no pool across careers), so it says why. */
const NO_EXAMPLE_NOTE =
  'Over several seasons there are no leaders to start from: pick your own with C on any row, or add one here.'

const ORDINAL = ['first', 'second', 'third']

export interface CompareProps {
  data: StatsData
  scope: StatsScope
  /** Shows the scope bar; left out when the screen around Compare has its own. */
  onScope?: (scope: StatsScope) => void
  state: CompareState
  /** Updates from the state as it is then: a late default never undoes a newer choice. */
  onState: (update: (state: CompareState) => CompareState) => void
  onOpenPlayer: (id: string) => void
  onOpenTeam: (id: string) => void
}

/**
 * Compare: three slots side by side, all players or all teams, one row per metric with the best value
 * in bold. One season ranks each slot among the same pool as the dashboards; several are read whole.
 */
export function StatsCompare({
  data,
  scope,
  onScope,
  state,
  onState,
  onOpenPlayer,
  onOpenTeam
}: CompareProps): React.JSX.Element {
  const { entity, mode } = state
  const columns = useMemo(() => compareColumns(state, data.catalogue), [state, data.catalogue])
  const list = useMemo(
    () => spanSeasons(state.span, scope, data.seasons),
    [state.span, scope, data.seasons]
  )
  const many = list.length > 1
  const zScores = state.zScores === true && !many
  const q = useMemo(() => compareQuery(state, columns, scope, list), [state, columns, scope, list])
  const { result, error } = useStatsQuery(q, data.version, FRESH)
  const ranked = useMemo(
    () => (result ? rankedResult(result, entity, many, zScores) : null),
    [result, entity, many, zScores]
  )

  // With no picks of the reader's own, the league's leaders in scope are shown as an example: derived
  // here, never written into the slots, so the tray stays empty (T1916). One season only, since the
  // leaders are who qualify in it.
  const own = !(state.autofill && noPicks(state.slots))
  const example = useMemo(() => {
    if (own || many || !ranked) return null
    const shown = fillSlots(NO_SLOTS, leaders(ranked, entity))
    // No leaders who qualify, no example (and no note claiming one).
    return noPicks(shown) ? null : shown
  }, [own, many, ranked, entity])
  const slots = example ?? state.slots
  const waitingExample = !own && !many && !ranked
  const tray = useTray()
  // The tray hears which leaders are on screen, so C or the peek on one of them keeps all three
  // (T1916, the manager's ruling 1a).
  const setExample = tray?.setExample
  // The leaders' names go with them into the tray, which would otherwise show "…" until each
  // player's record loads.
  const exampleNames = useMemo(() => {
    const names: Record<string, string> = {}
    for (const id of example ?? []) {
      const name = id ? ranked?.rows.find((r) => r.id === id)?.name : undefined
      if (id && name) names[id] = name
    }
    return names
  }, [example, ranked])
  useEffect(() => {
    setExample?.(example ? { entity, slots: example, names: exampleNames } : null)
    return () => setExample?.(null)
  }, [setExample, example, entity, exampleNames])

  // Over several seasons a player's own seasons say which metrics cover them.
  const infos = [
    usePlayerInfo(entity === 'player' ? slots[0] : null, data.version),
    usePlayerInfo(entity === 'player' ? slots[1] : null, data.version),
    usePlayerInfo(entity === 'player' ? slots[2] : null, data.version)
  ]
  const slotSeasons = slots.map((id, k) => {
    if (!id || !many) return null
    if (entity === 'team') return list
    const own = infos[k].value?.seasons
    return own ? own.filter((s) => list.includes(s)) : null
  })
  const view = compareView(
    ranked,
    slots,
    columns,
    data.byId,
    mode,
    entity,
    slotSeasons,
    state.columns[entity] === null,
    zScores
  )
  const filled = slots.filter((s) => s !== null).length

  const [searching, setSearching] = useState(false)
  const cq = useMemo(
    () => (entity === 'player' && many && searching ? candidatesQuery(scope, list) : null),
    [entity, many, searching, scope, list]
  )
  const pool = useStatsQuery(cq, data.version)
  const candidates = useMemo(
    () =>
      entity === 'team'
        ? teamCandidates(data.seasons, list)
        : playerCandidates(many ? pool.result : ranked),
    [entity, data.seasons, list, many, pool.result, ranked]
  )

  const tab = compareTab(entity)
  const categories = boardCategories(data.catalogue, tab)
  const update = (f: (s: CompareState) => CompareState): void => onState(f)
  const what = entity === 'team' ? 'team' : 'player'
  // A card's name for the words of its removal: the row in scope, else the record read for it.
  const cardName = (k: number): string => {
    const id = slots[k]
    if (!id) return ''
    return (
      ranked?.rows.find((r) => r.id === id)?.name ??
      (entity === 'player' ? infos[k].value?.name : candidates.find((c) => c.id === id)?.name) ??
      tray?.nameOf(id) ??
      id
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2.5">
        {onScope && (
          <ScopeBar scope={scope} seasons={data.seasons} entity={entity} onChange={onScope} />
        )}
        <Segmented
          label="Players or teams"
          value={entity}
          options={[
            { value: 'player' as Entity, label: 'Players' },
            { value: 'team' as Entity, label: 'Teams' }
          ]}
          // The switch clears the picks, so it is a step of undo when there are any (T1916).
          onChange={(e) => {
            if (own && e !== entity) {
              const n = noPicks(state.slots) ? 0 : state.slots.filter((s) => s !== null).length
              tray?.mark(
                'the kind compared',
                `Cleared ${n === 1 ? 'the pick' : `the ${n} picks`} to compare ${e === 'team' ? 'teams' : 'players'}`
              )
            }
            update((s) => setEntity(s, e))
          }}
        />
        <StatsSelect
          title="Seasons compared"
          value={state.span}
          options={spanOptions(scope, data.seasons)}
          onChange={(span) => update((s) => ({ ...s, span }))}
        />
        <Segmented
          label="Totals or rates"
          value={mode}
          options={dashboardModes()}
          onChange={(m) => update((s) => ({ ...s, mode: m }))}
        />
        {!many && (
          <CheckToggle
            on={zScores}
            onChange={(on) => update((s) => ({ ...s, zScores: on }))}
            title={Z_SCORE_HELP}
          >
            Z-scores
          </CheckToggle>
        )}
        <div className="ml-auto flex items-center gap-2">
          <StatsSelect
            title="Add a category's key stats"
            value=""
            options={[
              { value: '', label: 'Add a category…' },
              ...categories.map((c) => ({ value: c.id, label: c.label }))
            ]}
            onChange={(c) =>
              c && update((s) => setColumns(s, addCategory(columns, c, entity, data.catalogue)))
            }
          />
          <ColumnPicker
            tab={tab}
            catalogue={data.catalogue}
            columns={columns}
            onChange={(c) => update((s) => setColumns(s, c))}
            onReset={() => update((s) => setColumns(s, defaultColumns(s.entity, data.catalogue)))}
          />
        </div>
      </div>

      <div className={cn(GRID, 'items-stretch')}>
        <div className="flex flex-col justify-end gap-2 pb-1">
          <h1 className="m-0 text-[26px] leading-none font-bold tracking-[-0.03em]">Compare</h1>
          <div className="text-[12.5px] text-fg-2">{compareScopeLabel(scope, list, entity)}</div>
          <div className="text-[12px] leading-[1.4] text-pretty text-fg-3">
            {poolNote(entity, list, ranked)}
          </div>
          {(example || (!own && many)) && (
            <div
              data-compare-example=""
              className="text-[12px] leading-[1.4] text-pretty text-fg-2"
            >
              {example ? EXAMPLE_NOTE : NO_EXAMPLE_NOTE}
            </div>
          )}
        </div>
        {slots.map((id, k) => (
          <SlotCard
            key={k}
            slot={k}
            id={id}
            entity={entity}
            result={ranked}
            fallback={
              entity === 'player'
                ? (infos[k].value?.name ?? null)
                : (candidates.find((c) => c.id === id)?.name ?? null)
            }
            leads={filled > 1 && id ? `Leads ${view.leads[k]} of ${view.counted}` : ''}
            candidates={candidates}
            exclude={slots}
            loadingCandidates={entity === 'player' && many && pool.loading}
            onSearch={setSearching}
            // A slot changed here is a step of undo, as a pick made in the tray (T1916). Changed
            // while the example shows, what is on screen becomes the reader's picks: they chose to
            // compare against the others they were looking at.
            onPick={(v) => {
              const name = candidates.find((c) => c.id === v)?.name
              tray?.mark(`the ${ORDINAL[k]} pick in Compare`, undefined, {
                ...exampleNames,
                ...(name ? { [v]: name } : {})
              })
              update((s) => setSlot(example ? { ...s, slots: example } : s, k, v))
            }}
            // A removal says so with Undo, as one from the tray does.
            onRemove={() => {
              tray?.mark(
                `removing ${cardName(k)} from Compare`,
                `Removed ${cardName(k)} from Compare`,
                exampleNames
              )
              update((s) => setSlot(example ? { ...s, slots: example } : s, k, null))
            }}
            onOpen={() => id && (entity === 'team' ? onOpenTeam(id) : onOpenPlayer(id))}
            what={what}
          />
        ))}
      </div>

      {error ? (
        <Loading error={error} />
      ) : waitingExample ? (
        <Loading />
      ) : filled === 0 ? (
        <div className="py-10 text-center text-[13px] text-fg-3">Add a {what} to compare.</div>
      ) : !ranked ? (
        <Loading />
      ) : (
        <>
          <div className="flex flex-col" aria-label="Comparison">
            {view.groups.map((g) => (
              <div key={g.label} className="flex flex-col">
                <div
                  className={cn(
                    GRID,
                    'h-[34px] items-end border-b border-fg-3 pb-[7px] font-mono text-[11px] leading-none tracking-[0.04em] text-fg-3 uppercase'
                  )}
                >
                  <span className="text-fg">{g.label}</span>
                  <span className="col-span-3">{many ? 'Value' : 'Value · percentile · rank'}</span>
                </div>
                {g.rows.map((r) => (
                  <MetricRow
                    key={r.metric}
                    row={r}
                    quiet={compareGroupReasons(g.rows).length > 0}
                  />
                ))}
                {compareGroupReasons(g.rows).length > 0 && (
                  <div className="pt-1.5">
                    <GroupReasons reasons={compareGroupReasons(g.rows)} />
                  </div>
                )}
              </div>
            ))}
          </div>
          <Notes
            notes={[
              ...(rangeNote(scope, list) ? [rangeNote(scope, list)!] : []),
              ...unsaid(
                ranked.notes,
                view.groups.flatMap((g) => g.rows)
              )
            ]}
          />
        </>
      )}
    </div>
  )
}

function Swatch({ slot }: { slot: number }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-2.5 shrink-0 rounded-[3px]"
      style={{ background: `var(--s${slot + 1})` }}
    />
  )
}

function SlotCard({
  slot,
  id,
  entity,
  result,
  fallback,
  leads,
  candidates,
  exclude,
  loadingCandidates,
  onSearch,
  onPick,
  onRemove,
  onOpen,
  what
}: {
  slot: number
  id: string | null
  entity: Entity
  result: StatsResult | null
  fallback: string | null
  leads: string
  candidates: Candidate[]
  exclude: readonly (string | null)[]
  loadingCandidates: boolean
  onSearch: (open: boolean) => void
  onPick: (id: string) => void
  onRemove: () => void
  onOpen: () => void
  what: string
}): React.JSX.Element {
  const league = useLeague().id
  const search = (placeholder: string): React.JSX.Element => {
    const label = `${id ? 'Replace' : 'Add'} the ${ORDINAL[slot]} ${what}`
    return entity === 'team' ? (
      <TeamChooser
        title={label}
        value={null}
        choices={teamChoices(
          candidates
            .filter((c) => !exclude.includes(c.id))
            .map((c) => ({ id: c.id, code: c.detail, name: c.name }))
        )}
        placeholder={placeholder}
        onChange={onPick}
        className="w-full bg-paper"
      />
    ) : (
      <SlotSearch
        label={label}
        placeholder={placeholder}
        entity={entity}
        candidates={candidates}
        exclude={exclude}
        loading={loadingCandidates}
        onOpen={onSearch}
        onPick={onPick}
      />
    )
  }
  if (!id) {
    return (
      <div
        className="flex min-w-0 flex-col justify-center gap-3 rounded-[10px] border-[1.5px] border-dashed border-line px-4 py-3.5"
        data-slot={slot}
      >
        <div className="flex items-center gap-2 text-[13px] font-medium text-fg-2">
          <Swatch slot={slot} />
          Add a {ORDINAL[slot]} {what}
        </div>
        {search(`Search ${what === 'team' ? 'teams' : 'players'}`)}
      </div>
    )
  }
  const c = slotCard(result, id, entity, fallback)
  const facts = [
    c.team && entity === 'player' ? c.team : null,
    c.position,
    result ? `${c.games} G` : null
  ].filter(Boolean)
  return (
    <div
      className="flex min-w-0 flex-col gap-2.5 rounded-[10px] bg-panel px-4 pt-3.5 pb-3 shadow-[0_0_0_1px_var(--line)]"
      data-slot={slot}
    >
      <div className="flex items-center gap-2 text-[12px] leading-none text-fg-2">
        <Swatch slot={slot} />
        <span className="truncate font-mono text-[11.5px]">{facts.join(' · ')}</span>
        {entity === 'player' && result && !c.qualified && c.games > 0 && (
          <span
            title="Below the minutes the leaderboards ask, so no percentiles"
            className="rounded-[4px] px-[5px] py-[3px] font-mono text-[10.5px] text-fg-3 shadow-[inset_0_0_0_1px_var(--line)]"
          >
            NQ
          </span>
        )}
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${c.name}`}
          title="Remove from the comparison"
          className="ml-auto flex size-[22px] cursor-pointer items-center justify-center rounded-[5px] text-fg-3 hover:bg-hover hover:text-fg"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <button
        type="button"
        {...linkRest({ kind: entity, id, league })}
        onClick={onOpen}
        title={entity === 'team' ? 'Open the team dashboard' : 'Open the player dashboard'}
        className="flex min-w-0 cursor-pointer text-left text-[22px] leading-[1.1] font-bold tracking-[-0.03em] hover:text-cobalt"
      >
        {/* The series keep their own colour (the swatch); the gold is the mark alone. */}
        <FavouriteName kind={entity} id={id} className="gap-1.5 [&>span:first-child_svg]:size-4">
          {c.name}
        </FavouriteName>
      </button>
      <div className="flex justify-end font-mono text-[11px] text-fg-3">{leads}</div>
      {search(`Replace with…`)}
    </div>
  )
}

/** A search that lists matches under it; a click or Enter puts the first in the slot. */
function SlotSearch({
  entity,
  label,
  placeholder,
  candidates,
  exclude,
  loading,
  onOpen,
  onPick
}: {
  entity: Entity
  label: string
  placeholder: string
  candidates: Candidate[]
  exclude: readonly (string | null)[]
  loading: boolean
  onOpen: (open: boolean) => void
  onPick: (id: string) => void
}): React.JSX.Element {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const matches = open ? searchCandidates(candidates, text, exclude) : []
  const pick = (id: string): void => {
    onPick(id)
    setText('')
    setOpen(false)
    onOpen(false)
  }
  return (
    <div className="relative">
      <input
        value={text}
        aria-label={label}
        placeholder={placeholder}
        onFocus={() => {
          setOpen(true)
          onOpen(true)
        }}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          // Typing searches even when the window had no focus to give the input.
          onOpen(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && matches[0]) pick(matches[0].id)
          if (e.key === 'Escape') setOpen(false)
        }}
        className="h-7 w-full rounded-[6px] border border-line bg-paper px-2 text-[12.5px] text-fg outline-none"
      />
      {open && (
        <ul
          role="listbox"
          aria-label={label}
          className="absolute inset-x-0 top-8 z-40 m-0 max-h-[280px] list-none overflow-auto rounded-[8px] bg-panel p-1 shadow-[0_0_0_1px_var(--line),0_10px_28px_rgba(0,0,0,0.18)]"
        >
          {matches.map((m) => (
            <li key={m.id} role="option" aria-selected={false}>
              <button
                type="button"
                // Before the input's blur closes the list.
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick(m.id)
                }}
                className="flex h-[30px] w-full cursor-pointer items-center gap-2 rounded-[5px] px-2 text-left text-[12.5px] hover:bg-hover"
              >
                <FavouriteMark kind={entity} id={m.id} />
                <span className="min-w-0 flex-1 truncate text-fg">{m.name}</span>
                <span className="font-mono text-[11px] text-fg-3">{m.detail}</span>
              </button>
            </li>
          ))}
          {matches.length === 0 && (
            <li className="px-2 py-2 text-[12px] text-fg-3">
              {loading ? 'Loading…' : 'No match.'}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

function MetricRow({
  row,
  quiet
}: {
  row: CompareRow
  /** The group says its reasons once below (`compareGroupReasons`): this row keeps its own on hover. */
  quiet: boolean
}): React.JSX.Element {
  const label = (
    <span
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Focusable so a keyboard opens the statistic's card, as the pointer does on hover.
      tabIndex={0}
      className={cn(
        'min-w-0 cursor-default truncate text-[12.5px] text-fg-2 outline-none',
        row.missing && 'text-fg-3'
      )}
    >
      {row.label}
    </span>
  )
  return (
    <div
      className={cn(GRID, 'h-[36px] items-center border-b border-line-2')}
      data-metric={row.metric}
    >
      <div className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap">
        {row.info ? (
          <MetricHover info={row.info} missing={row.missing}>
            {label}
          </MetricHover>
        ) : (
          label
        )}
        {row.info && <StabilityMark info={row.info} className="self-center text-fg-3" />}
        {row.sub && <span className="font-mono text-[10.5px] text-fg-3">{row.sub}</span>}
      </div>
      {row.cells.map((c, k) =>
        c === null ? (
          <span key={k} />
        ) : (
          <div
            key={k}
            title={c.title || undefined}
            data-cell={k}
            className="grid min-w-0 grid-cols-[72px_minmax(0,1fr)_40px] items-center gap-3"
          >
            <span
              className={cn(
                'font-mono tabular-nums',
                c.lead ? 'text-[13.5px] font-bold text-fg' : 'text-[13px] text-fg-2',
                c.text === '—' && 'text-fg-3'
              )}
              data-lead={c.lead || undefined}
            >
              {c.text}
            </span>
            {c.percentile !== null ? (
              <div className="px-[13px]">
                <PercentileBar
                  percentile={c.percentile}
                  neutral={row.info?.direction === 'neutral'}
                  // Explore's Compare panel: a surface of its own (T1908).
                  reveal="compare"
                />
              </div>
            ) : (
              <span className="truncate text-[11.5px] text-fg-3">
                {k === 0 && row.missing ? (
                  quiet ? (
                    <span className="sr-only">{row.missing}</span>
                  ) : (
                    row.missing
                  )
                ) : (
                  ''
                )}
              </span>
            )}
            <span className="text-right font-mono text-[11px] text-fg-3">{c.rank ?? ''}</span>
          </div>
        )
      )}
    </div>
  )
}

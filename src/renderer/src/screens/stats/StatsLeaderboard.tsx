import { useMemo, useRef, useState } from 'react'
import { Download, Search } from 'lucide-react'
import {
  AddCondition,
  ConditionPart,
  Joiner,
  Part,
  PartGroup,
  SelectPart,
  ViewState
} from '@/components/stats/BoardLine'
import { CategoryTabs, ViewChips } from '@/components/stats/CategoryBar'
import { ColumnPicker } from '@/components/stats/ColumnPicker'
import { FiltersControl } from '@/components/stats/FiltersControl'
import { CheckToggle, Segmented, StatsButton, StatsSelect } from '@/components/stats/controls'
import { HeatLegend, LeaderTable } from '@/components/stats/LeaderTable'
import { ScopeBar } from '@/components/stats/ScopeBar'
import { ViewsMenu } from '@/components/stats/ViewsMenu'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/format'
import { teamsByCode } from '@/lib/stats/home'
import { useScreenState } from '@/lib/stats/session'
import {
  boardCategories,
  categoryViews,
  hasSides,
  parentOf,
  viewOf,
  type CategoryView
} from '@/lib/stats/categoryViews'
import {
  bestFirst,
  boardModes,
  csvFileName,
  defaultBoard,
  engineSort,
  leaderboardCsv,
  leaderboardQuery,
  leftOutWords,
  boardOnScreen,
  knownBoard,
  nextBoard,
  boardRows,
  placesFor,
  unlistedByName,
  unlistedNote,
  type LeaderboardOpen,
  modeWords,
  normalizeBoard,
  rankedForBoard,
  shrunkPatch,
  rowWords,
  tabOf,
  tabsOf
} from '@/lib/stats/leaderboard'
import { moveToSeason, rangeLabel, seasonOf, type StatsScope } from '@/lib/stats/scope'
import { momentsIn } from '@/lib/stats/splits'
import { useSlowMark, useStatsQuery, type StatsData } from '@/lib/stats/useStats'
import { TeamChooser } from '@/components/stats/TeamChooser'
import { teamIn } from '@/lib/stats/team'
import { ALL_TEAMS, teamChoices } from '@/lib/stats/teamSearch'
import { Z_SCORE_HELP, zScored } from '@/lib/stats/zScores'
import { currentLeague, seasonLabel, useLeague } from '@/lib/stats/league'
import {
  attributeItems,
  conditionId,
  conditionKey,
  conditionText,
  filteredQuery,
  filterNote,
  isComplete,
  itemsByKey,
  metricItems,
  rankFiltered
} from '@/lib/stats/filters'
import {
  boardChange,
  boardChangeKey,
  countWords,
  removalToast,
  sameBoard,
  sameQuestion,
  scopeChange,
  scopeChangeKey,
  whatWords,
  whenWords,
  whoWords,
  type BoardWords
} from '@/lib/stats/boardLine'
import { pushUndo, useUndoHandler } from '@/lib/undo'
import { resolveView, useViewLinks, viewRef, type ViewRef } from '@/lib/stats/viewLinks'
import { viewsPlace, type ViewStep } from '@/lib/stats/viewSteps'
import { favouritesEmpty, useFavourites } from '@/lib/stats/favourites'
import { leaderboardQualifier } from '@/lib/stats/qualifying'
import type { Entity, LeaderboardBoard, StatsFilter, StatsView } from '@shared/stats/types'

export type { LeaderboardOpen }

/** The board as the reader left it, for the board opened (`nonce`), and the saved view it stands for. */
interface OwnBoard {
  nonce: number | null
  board: LeaderboardBoard
  /** The saved view, by id and when it was first saved; null or absent for a board from no view. */
  view?: ViewRef | null
}

/** What an undo step of the board puts back (D59); a saved view's steps are the league's (`viewSteps`). */
type BoardStep =
  | { kind: 'board'; board: LeaderboardBoard; view: ViewRef | null }
  | { kind: 'scope'; scope: StatsScope }

/** Every setting a saved view may leave out, at its default: Revert replaces the board with the view. */
const ABSENT: Partial<LeaderboardBoard> = {
  shrunk: false,
  zScores: false,
  favourites: false,
  team: null,
  split: null,
  category: '',
  view: '',
  filters: []
}

/**
 * A tab per category (D52) over the position groups or a team's side, a category's presets as chips,
 * the column picker, saved views and CSV.
 */
export function StatsLeaderboard({
  entity,
  data,
  scope,
  onScope,
  open,
  views,
  onSaveView,
  onDeleteView,
  onOpenView,
  onOpenRow
}: {
  entity: Entity
  data: StatsData
  scope: StatsScope
  onScope: (scope: StatsScope) => void
  open: LeaderboardOpen | null
  views: StatsView[]
  /** Saves under a name (the same name replaces that view) and gives the view as saved. */
  onSaveView: (name: string, board: LeaderboardBoard) => Promise<StatsView>
  onDeleteView: (view: StatsView) => Promise<void>
  onOpenView: (view: StatsView) => void
  /** A name opens its dashboard. */
  onOpenRow?: (id: string) => void
}): React.JSX.Element {
  const screen = entity === 'player' ? 'players' : 'teams'
  // The board on screen: the one opened (until the user changes it), else the default tab's. With it,
  // the saved view it stands for (D59), so a board changed since it was opened can say so.
  const [own, setOwn] = useScreenState<OwnBoard | null>(screen, 'board', null)
  const opened = open && open.board.entity === entity ? open : null
  const mine = own && own.nonce === (opened?.nonce ?? null) ? own : null
  const held = mine?.board ?? opened?.board ?? defaultBoard(entity, tabsOf(entity)[0].id, data.byId)
  // What the reader sees and every control reads (the table, the CSV, the picker, the line): the board
  // within its limit. The board held keeps a column past it, whichever way it came (a view saved by an
  // earlier build, Back, an undo, a revert), so the line names what is left out until the columns change.
  const { board, leftOut: leftOutIds } = useMemo(
    () => boardOnScreen(held, data.byId),
    [held, data.byId]
  )
  // The view as opened, and what it is now, should undo have put the view back (T1915).
  useViewLinks()
  const viewId = resolveView(mine ? (mine.view ?? null) : (opened?.view ?? null))
  const setBoard = (b: LeaderboardBoard, view: ViewRef | null = viewId): void =>
    setOwn({ nonce: opened?.nonce ?? null, board: b, view })
  // Found in place, not through a helper given `viewId`: the compiler would take a call for a change to it.
  const savedView = viewId === null ? null : (views.find((v) => viewRef(v) === viewId) ?? null)
  const savedBoard = useMemo(
    () => (savedView ? normalizeBoard(savedView.board, data.byId) : null),
    [savedView, data.byId]
  )
  const edited = savedBoard !== null && !sameBoard(board, savedBoard)
  const leftOut = leftOutWords(
    leftOutIds,
    tabOf(entity, board.tab),
    (id) => data.byId.get(id)?.label
  )
  const league = useLeague()
  const place = `${screen}|${league.id}`
  const viewPlace = viewsPlace(league.id)
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState<{ nonce: number | null; id: string } | null>(null)
  const selected =
    picked && picked.nonce === (opened?.nonce ?? null) ? picked.id : (opened?.selected ?? null)
  const [notice, setNotice] = useState<string | null>(null)

  const tab = tabOf(entity, board.tab)
  const query = useMemo(
    () =>
      data.byId.size > 0 && board.columns.length > 0
        ? leaderboardQuery(board, scope, data.byId)
        : null,
    [board, scope, data.byId]
  )
  // The filters (T1701.2, D51): the engine answers the rows that pass; the board's own rows stay the
  // pool their shading is read against, so a filtered row keeps its league percentile.
  const filterItems = useMemo(
    () => [...attributeItems(league, entity), ...metricItems(data.catalogue, tab)],
    [league, entity, data.catalogue, tab]
  )
  const itemOf = useMemo(() => itemsByKey(filterItems), [filterItems])
  const fquery = useMemo(() => filteredQuery(query, board, itemOf), [query, board, itemOf])
  const unfiltered = useStatsQuery(query, data.version)
  const filtered = useStatsQuery(fquery, data.version)
  const result = fquery ? filtered.result : unfiltered.result
  const loading = unfiltered.loading || (fquery !== null && filtered.loading)
  const boardBox = useRef<HTMLDivElement>(null)
  useSlowMark(boardBox, loading && result !== null)
  const error = unfiltered.error ?? (fquery ? filtered.error : null)
  // The favourites filter (T1601.3): the league's favourites at their rank on the whole board. Those
  // the board did not fetch (past its 1,000 rows) are placed by the engine (`placesFor`).
  const favourites = useFavourites()
  const favSet = entity === 'player' ? favourites.players : favourites.teams
  const placesQuery = useMemo(() => {
    const asked = fquery ?? query
    const places = result && asked ? placesFor(result, board, favSet, asked.sort?.metric) : null
    return places && asked ? { ...asked, places } : null
  }, [result, query, fquery, board, favSet])
  const placed = useStatsQuery(placesQuery, data.version, { keepLast: false }).result
  const ranked = useMemo(() => {
    if (!result) return []
    const extras = placesQuery ? (placed?.rows ?? []) : []
    // One pool for the percentiles: the fetched rows, and the favourites placed past them.
    const all = { ...result, rows: [...result.rows, ...extras] }
    const engineRanks = query?.rankAmong !== undefined
    const merged = fquery
      ? rankFiltered(all, unfiltered.result, tab, engineRanks, board.zScores === true)
      : rankedForBoard(all, tab, query)
    // A filtered board keeps its whole pool's scores (`rankFiltered`); the rest are read in its own.
    const scored = board.zScores && !fquery ? zScored(merged) : merged
    return boardRows(
      { ...scored, rows: scored.rows.slice(0, result.rows.length) },
      board,
      search,
      opened?.selected ?? null,
      board.favourites ? favSet : null,
      scored.rows.slice(result.rows.length)
    )
  }, [
    result,
    placed,
    placesQuery,
    tab,
    board,
    search,
    opened?.selected,
    favSet,
    fquery,
    unfiltered.result,
    query
  ])
  const unlisted = useMemo(
    () =>
      result && placesQuery
        ? unlistedNote(unlistedByName(result, board, favSet, placed?.rows ?? []))
        : null,
    [result, placesQuery, board, favSet, placed]
  )
  const rows = useMemo(() => ranked.map((x) => x.row), [ranked])
  const ranks = useMemo(() => ranked.map((x) => x.rank), [ranked])
  // The category tab: one the league has for this kind of row, else Overview (every view saved
  // before categories, and a category the league switched to lacks).
  const categories = boardCategories(data.catalogue, tab)
  const category = categories.some((c) => c.id === board.category) ? (board.category ?? '') : ''
  const presets = category ? categoryViews(data.catalogue, tab, category) : []
  const view = category ? viewOf(presets, board.view) : null
  const parent = view ? (parentOf(presets, view.key)?.key ?? null) : null
  const same = (ids: readonly string[]): boolean =>
    ids.length === board.columns.length && ids.every((id, i) => board.columns[i] === id)
  const custom = view
    ? !same(view.metrics)
    : !same(defaultBoard(entity, board.tab, data.byId).columns)
  const teams = seasonOf(data.seasons, scope.season)?.teams ?? []

  // The words that name the board's parts and changes (D59): the line's, and the undo toast's.
  const presetLabel = (key: string): string | null => {
    for (const p of presets) {
      if (p.key === key) return p.label
      const child = p.children?.find((c) => c.key === key)
      if (child) return child.label
    }
    return null
  }
  const words: BoardWords = {
    metric: (id) => data.byId.get(id)?.label ?? id,
    category: (id) => categories.find((c) => c.id === id)?.label ?? id,
    view: presetLabel,
    team: (id) => teamIn(data.seasons, scope.season, id).code,
    filter: (f: StatsFilter) =>
      conditionText(
        f,
        itemOf.get(conditionKey(f)),
        f.metric ? data.byId.get(f.metric) : undefined,
        board.mode
      )
  }

  // A new question puts the reader at the top of its answer (T1909): a change of the sort, the filters,
  // the category, the mode, Qualified only, the team, the season or the type, and the undo of one. The
  // columns alone are the same question, so a column added or moved keeps the place. Back and Forward
  // put the kept scroll back (StatsApp); the scroll across is never touched.
  const toTop = (): void => {
    if (boardBox.current) boardBox.current.scrollTop = 0
  }

  /** Every change of the board goes through here, and each is a step Ctrl+Z takes back (D59). */
  const update = (patch: Partial<LeaderboardBoard>, label?: string, toast?: string): void => {
    const next = nextBoard(held, board, patch)
    // The sorted column was removed: sort as the engine now does.
    if (next.sort.by !== 'name' && !next.columns.includes(next.sort.by)) {
      const { metric, dir } = engineSort(next, data.byId)
      next.sort = { by: metric, dir }
    }
    if (!sameBoard(held, next)) {
      // Named and judged by what the reader sees: a view sorted on its column left out shows the
      // engine's sort, so a change of its columns is not "the sort by Points".
      const named = label ?? boardChange(board, normalizeBoard(next, data.byId), words)
      // The board as held, so an undo puts back a column left out with its line.
      const step: BoardStep = { kind: 'board', board: held, view: viewId }
      const key = label ? undefined : boardChangeKey(board, normalizeBoard(next, data.byId))
      // The board's steps each hold the whole board: taken back newest first (`ordered`).
      pushUndo(place, named, step, {
        toast: toast ?? removalToast(named),
        ordered: true,
        ...(key ? { key } : {})
      })
    }
    if (!sameQuestion({ board: normalizeBoard(next, data.byId) }, { board })) toTop()
    setBoard(next)
  }
  /** The scope, changed from the board's line, is a step too. */
  const changeScope = (next: StatsScope): void => {
    if (JSON.stringify(next) === JSON.stringify(scope)) return
    const step: BoardStep = { kind: 'scope', scope }
    const key = scopeChangeKey(scope, next)
    pushUndo(place, scopeChange(scope, next, entity), step, {
      ordered: true,
      ...(key ? { key } : {})
    })
    toTop()
    onScope(next)
  }
  useUndoHandler(place, async (stored) => {
    const step = stored as BoardStep
    if (step.kind === 'board') {
      if (!sameQuestion({ board: normalizeBoard(step.board, data.byId) }, { board })) toTop()
      setBoard(step.board, step.view)
    } else {
      toTop()
      onScope(step.scope)
    }
  })

  /** Saves the board under a name; one of that name is replaced, and the step puts it back. */
  const saveAs = async (name: string): Promise<void> => {
    const trimmed = name.trim()
    const before = views.find(
      (v) => v.name.localeCompare(trimmed, undefined, { sensitivity: 'base' }) === 0
    )
    const saved = await onSaveView(trimmed, board)
    const step: ViewStep = before
      ? {
          kind: 'view-saved-over',
          name: before.name,
          board: before.board,
          ref: viewRef(saved),
          prev: before.updatedAt,
          updatedAt: saved.updatedAt
        }
      : {
          kind: 'view-added',
          ref: viewRef(saved),
          name: saved.name,
          updatedAt: saved.updatedAt,
          from: viewId
        }
    pushUndo(viewPlace, before ? `saving over “${before.name}”` : `saving “${saved.name}”`, step, {
      kind: 'lasting',
      ...(before ? { toast: `Saved over “${before.name}”` } : {})
    })
    setBoard(board, viewRef(saved))
  }
  const deleteView = async (v: StatsView): Promise<void> => {
    await onDeleteView(v)
    const step: ViewStep = { kind: 'view-deleted', view: v }
    pushUndo(viewPlace, `deleting “${v.name}”`, step, {
      kind: 'lasting',
      toast: `Deleted “${v.name}”`
    })
  }
  const openView = (v: StatsView): void => {
    const step: BoardStep = { kind: 'board', board: held, view: viewId }
    pushUndo(place, `opening “${v.name}”`, step, { ordered: true })
    // A view is a question of its own: its answer is read from the top. Its undo, like any board
    // step's, goes back to the top only if the board it puts back asks something else.
    toTop()
    onOpenView(v)
  }
  const revert = (): void => {
    if (!savedView || !savedBoard) return
    // The view as saved, every setting it leaves out at its default: a revert replaces the board. As
    // stored, so a column it holds past the board's limit is named again.
    update(
      { ...ABSENT, ...knownBoard(savedView.board, data.byId) },
      `reverting to “${savedView.name}”`,
      `Reverted to “${savedView.name}”`
    )
  }
  const [filtersOpen, setFiltersOpen] = useState(false)
  const lineRef = useRef<HTMLDivElement>(null)
  /** The condition whose words opened the Filters panel, for focus to go back to. */
  const openedFrom = useRef<HTMLElement | null>(null)
  /** After a condition is removed by its cross, focus goes to the one now in its place, or "+ Condition". */
  const focusCondition = (i: number): void => {
    requestAnimationFrame(() => {
      const line = lineRef.current
      if (!line) return
      const edits = line.querySelectorAll<HTMLElement>('[data-chip] > button:first-child')
      ;(edits[i] ?? line.querySelector<HTMLElement>('[data-part="filters"]'))?.focus()
    })
  }
  const sortBy = (by: string): void => {
    const dir =
      board.sort.by === by
        ? board.sort.dir === 'asc'
          ? 'desc'
          : 'asc'
        : by === 'name'
          ? 'asc'
          : bestFirst(data.byId.get(by))
    update({ sort: { by, dir } })
  }
  const switchTab = (id: string): void => {
    const next = defaultBoard(entity, id, data.byId)
    update({
      ...next,
      mode: board.mode,
      qualifiedOnly: board.qualifiedOnly,
      shrunk: board.shrunk ?? false,
      zScores: board.zScores ?? false,
      favourites: board.favourites ?? false,
      team: board.team,
      split: board.split ?? null,
      ...(board.filters ? { filters: board.filters } : {}),
      category: '',
      view: ''
    })
  }
  /** A preset's columns, keeping the sort when its column stays, else best first by the first. */
  const showView = (
    v: CategoryView | null,
    patch: Partial<LeaderboardBoard> & { category: string }
  ): void => {
    if (!v) {
      switchTab(patch.tab ?? board.tab)
      return
    }
    const keep = v.metrics.includes(board.sort.by)
    update({
      ...patch,
      view: v.key,
      columns: v.metrics,
      sort: keep ? board.sort : { by: v.metrics[0], dir: bestFirst(data.byId.get(v.metrics[0])) }
    })
  }
  const pickCategory = (id: string): void => {
    if (!id) {
      switchTab(board.tab)
      return
    }
    showView(viewOf(categoryViews(data.catalogue, tab, id), undefined), { category: id })
  }
  const pickView = (key: string): void => showView(viewOf(presets, key), { category })
  /** A position keeps the columns; a team's side shows the same preset from the other side. */
  const pickTab = (id: string): void => {
    if (entity === 'player') {
      update({ tab: id })
      return
    }
    if (!category) {
      switchTab(id)
      return
    }
    const next = categoryViews(data.catalogue, tabOf(entity, id), category)
    // A side with nothing in the category keeps the columns and says so under the tabs.
    if (next.length === 0) update({ tab: id })
    else showView(viewOf(next, view?.key), { category, tab: id })
  }

  async function exportCsv(): Promise<void> {
    setNotice(null)
    try {
      const path = await api.stats.exportCsv(
        csvFileName(board, scope, rangeLabel(scope, entity)),
        leaderboardCsv(rows, board, data.byId, ranks)
      )
      if (path) setNotice(`Saved ${rows.length} rows to ${path}`)
    } catch (err) {
      setNotice(errorMessage(err))
    }
  }

  // A category names what is on screen: '2026-27 guard shooting leaderboard', '2026-27 team
  // shooting leaderboard · opponents'; Overview keeps the tab's own title.
  const categoryLabel = categories.find((c) => c.id === category)?.label.toLowerCase()
  const title = !categoryLabel
    ? `${seasonLabel(scope.season)} ${tab.title} leaderboard`
    : entity === 'player'
      ? `${seasonLabel(scope.season)} ${tab.title} ${categoryLabel} leaderboard`
      : `${seasonLabel(scope.season)} team ${categoryLabel} leaderboard${
          hasSides(tab, category) && tab.id === 'defense' ? ' · opponents' : ''
        }`
  const qualifyNote = tab.qualifier ? leaderboardQualifier() : 'Every team qualifies'
  const sortLabel =
    board.sort.by === 'name' ? 'name' : (data.byId.get(board.sort.by)?.label ?? board.sort.by)

  // Who: the position or a team's side, and favourites only.
  const sides = entity === 'player' || !category || hasSides(tab, category)
  const sideLabel = (id: string): string =>
    entity === 'team' && category
      ? id === 'offense'
        ? 'Team'
        : 'Opponents'
      : tabOf(entity, id).label
  const who = whoWords(
    board,
    words,
    entity === 'team' ? (sides ? sideLabel(tab.id) : 'Teams') : undefined
  )
  const filters = board.filters ?? []
  const finished = filters.filter(isComplete).length

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3.5 px-8 pt-[22px] pb-4">
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-3.5">
        <header className="order-1 flex min-w-0 grow basis-0 flex-col gap-[7px]">
          <h1
            title={title}
            className="m-0 truncate text-[26px] leading-[1.1] font-semibold tracking-[-0.025em] first-letter:uppercase"
          >
            {title}
          </h1>
          {/* What the line does not say (T1915): the qualifying rule in full, what shrinking does
              and the shading. Contained, so its length never widens the header past its title. */}
          <div className="text-[13px] text-fg-3 [contain:inline-size]">
            {qualifyNote}
            {board.shrunk ? ' · Shrunk rates (S) rank every row' : ''} · Shading is percentile
            within {entity === 'player' ? 'position' : 'the league'}
          </div>
        </header>

        {/* The board as one line (D59): when, who, in what, how counted, where. */}
        <div
          ref={lineRef}
          className="order-3 flex min-w-0 basis-full items-start justify-between gap-4"
          data-board-line=""
        >
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-2">
            <SelectPart
              id="season"
              title="Season"
              value={scope.season}
              options={data.seasons.map((s) => ({ value: s.season, label: seasonLabel(s.season) }))}
              onChange={(s) => changeScope(moveToSeason(scope, s, data.seasons))}
            />
            <Part id="when" label="When" words={whenWords(scope, board)} width={470}>
              <ScopeBar
                scope={scope}
                seasons={data.seasons}
                entity={entity}
                labelled
                withSeason={false}
                arrows
                onChange={changeScope}
              />
              <PartGroup label="Moments of the game">
                <StatsSelect
                  title="Moments of the game"
                  value={board.split ?? ''}
                  options={momentsIn()}
                  onChange={(split) => update({ split: split || null })}
                  className="w-[200px]"
                />
              </PartGroup>
            </Part>
            <Joiner>·</Joiner>
            <Part id="who" label="Who" words={who} width={entity === 'player' ? 330 : 280}>
              {sides && (
                <PartGroup label={entity === 'player' ? 'Position' : 'Team or opponents'}>
                  <Segmented
                    label={entity === 'player' ? 'Position' : 'Team or opponents'}
                    value={tab.id}
                    options={tabsOf(entity).map((t) => ({ value: t.id, label: sideLabel(t.id) }))}
                    onChange={pickTab}
                    arrows
                  />
                </PartGroup>
              )}
              <PartGroup label="Only">
                <div>
                  <CheckToggle
                    on={board.favourites ?? false}
                    onChange={(on) => update({ favourites: on })}
                    title="Only your favourites, each at its rank on the whole board"
                  >
                    Favourites
                  </CheckToggle>
                </div>
              </PartGroup>
            </Part>
            {entity === 'player' && (
              <>
                <Joiner>on</Joiner>
                <TeamChooser
                  title="Team"
                  value={board.team ?? ''}
                  choices={[ALL_TEAMS, ...teamChoices(teams)]}
                  // A team with none that season still narrows the board: it is named, never "All teams".
                  label={
                    board.team ? teamIn(data.seasons, scope.season, board.team).code : undefined
                  }
                  onChange={(t) => update({ team: t || null })}
                  className="h-[26px] gap-[5px] rounded-[7px] border-0 px-[9px] text-[13px] font-medium shadow-[0_0_0_1px_var(--line)] hover:bg-hover"
                />
              </>
            )}
            <Joiner>in</Joiner>
            <Part
              id="what"
              label="What"
              words={whatWords(
                categories.find((c) => c.id === category)?.label ?? 'Overview',
                view?.label ?? null,
                custom
              )}
              width={540}
            >
              <PartGroup label="Category">
                <CategoryTabs
                  categories={categories}
                  value={category}
                  onChange={pickCategory}
                  arrows
                />
              </PartGroup>
              {category && presets.length === 0 && (
                <div className="text-[12.5px] text-fg-3" data-view-empty="">
                  No {tab.id === 'defense' ? "opponents'" : "team's own"} metrics in{' '}
                  {categories.find((c) => c.id === category)?.label}.
                </div>
              )}
              {(presets.length > 0 || custom) && (
                <PartGroup label="Preset">
                  <ViewChips
                    views={presets}
                    active={view?.key ?? null}
                    parent={parent}
                    custom={custom}
                    onPick={pickView}
                  />
                </PartGroup>
              )}
            </Part>
            <Joiner>·</Joiner>
            <SelectPart
              id="mode"
              title="Totals or rates"
              value={board.mode}
              options={boardModes()}
              onChange={(mode) => update({ mode })}
            />
            <Part
              id="count"
              label="How counted"
              words={countWords(board, tab.qualifier !== undefined && tab.qualifier !== null)}
              width={300}
            >
              <div className="flex flex-col items-start gap-1.5">
                {tab.qualifier && (
                  <CheckToggle
                    on={board.qualifiedOnly}
                    onChange={(qualifiedOnly) => update({ qualifiedOnly })}
                    title={leaderboardQualifier()}
                  >
                    Qualified only
                  </CheckToggle>
                )}
                <CheckToggle
                  on={board.shrunk ?? false}
                  onChange={(on) => update(shrunkPatch(on))}
                  title="Each rate with a measured prior pulled toward the league by it, so a small sample can rank. Hover a value for its raw figure."
                >
                  Shrunk rates
                </CheckToggle>
                <CheckToggle
                  on={board.zScores ?? false}
                  onChange={(on) => update({ zScores: on })}
                  title={Z_SCORE_HELP}
                >
                  Z-scores
                </CheckToggle>
              </div>
            </Part>
            {filters.length > 0 && <Joiner>where</Joiner>}
            {filters.map((f, i) => {
              const item = itemOf.get(conditionKey(f))
              const text = words.filter(f)
              return (
                <ConditionPart
                  key={`${conditionId(f)}-${i}`}
                  id={conditionId(f)}
                  text={text}
                  off={!isComplete(f) || Boolean(item?.reason)}
                  title={item?.reason ?? text}
                  onOpen={(el) => {
                    openedFrom.current = el
                    setFiltersOpen(true)
                  }}
                  onRemove={() => {
                    update({ filters: filters.filter((_, j) => j !== i) })
                    focusCondition(i)
                  }}
                />
              )
            })}
            {/* T1701's Filters panel (D51), opened from "+ Condition" or a condition's words. */}
            <FiltersControl
              boardPanel
              items={filterItems}
              filters={filters}
              byId={data.byId}
              mode={board.mode}
              seasons={query?.scope.seasons ?? []}
              onChange={(next) => update({ filters: next })}
              align="start"
              open={filtersOpen}
              onOpenChange={(o) => {
                if (o) openedFrom.current = null
                setFiltersOpen(o)
              }}
              onCloseAutoFocus={(e) => {
                // Opened from a condition's words: focus goes back to that condition.
                const from = openedFrom.current
                openedFrom.current = null
                if (from?.isConnected) {
                  e.preventDefault()
                  from.focus()
                }
              }}
              trigger={<AddCondition count={finished} />}
            />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <label className="flex h-7 w-[150px] items-center gap-[7px] rounded-[var(--lg-pill)] border border-line bg-panel px-2.5 text-fg-3">
              <Search className="size-3.5 shrink-0" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={entity === 'player' ? 'Player' : 'Team'}
                aria-label="Search"
                className="min-w-0 flex-1 bg-transparent text-[12.5px] text-fg outline-none"
              />
            </label>
          </div>
        </div>
        {/* After the line in the focus order (D59): the line is what the reader changes most; the
            header's buttons sit beside the title by CSS order, never wrapping under it. They leave the
            title 436 px (the scoring board's title whole at 1280): the view's name gives way first, then
            the title, each whole on hover. */}
        <div className="order-2 flex max-w-[calc(100%-460px)] min-w-0 shrink-0 items-center gap-3">
          {savedView && (
            <ViewState
              name={savedView.name}
              edited={edited}
              onSave={() => saveAs(savedView.name)}
              onSaveAsNew={saveAs}
              onRevert={revert}
            />
          )}
          <div className="flex shrink-0 items-center gap-2">
            <ColumnPicker
              boardPanel
              tab={tab}
              catalogue={data.catalogue}
              columns={board.columns}
              onChange={(columns) => update({ columns })}
              onReset={() =>
                update({
                  columns: view ? view.metrics : defaultBoard(entity, board.tab, data.byId).columns
                })
              }
              category={category}
            />
            <StatsButton
              title="Save this table as CSV"
              onClick={() => void exportCsv()}
              disabled={!rows.length}
            >
              <Download className="size-3.5" />
              CSV
            </StatsButton>
            <ViewsMenu views={views} onOpen={openView} onSave={saveAs} onDelete={deleteView} />
          </div>
        </div>
      </div>

      {/* The table scrolls inside the page: marked, so Back comes back to the row it was left on. */}
      {/* The rows stay while the next arrive; dimmed only for a slow read (D58, T1909). */}
      <div
        ref={boardBox}
        data-keep-scroll="board"
        className="relative min-h-0 flex-1 overflow-auto rounded-[var(--lg-radius)] border border-line bg-panel data-[slow]:opacity-60"
      >
        {result && (
          <LeaderTable
            rows={rows}
            ranks={ranks}
            board={board}
            tab={tab}
            columns={result.columns}
            byId={data.byId}
            selected={selected}
            onSelect={(id) => setPicked({ nonce: opened?.nonce ?? null, id })}
            onOpen={onOpenRow}
            onSort={sortBy}
            league={league.id}
            teams={teamsByCode(seasonOf(data.seasons, scope.season))}
            scroller={boardBox}
          />
        )}
        {!result && loading && (
          <div className="py-16 text-center text-[13px] text-fg-3">Loading the table…</div>
        )}
        {error && <div className="py-16 text-center text-[13px] text-bad">{error}</div>}
        {result && !loading && rows.length === 0 && board.favourites && (
          <div className="py-16 text-center text-[13px] text-fg-3">
            {favouritesEmpty(
              currentLeague().name,
              entity,
              favSet.size,
              favourites.players.size + favourites.teams.size,
              search
            )}
          </div>
        )}
        {result && !loading && rows.length === 0 && !board.favourites && (
          <div className="flex flex-col items-center gap-3 py-16">
            <div className="text-[14px] font-medium text-fg-2">
              No {entity === 'player' ? 'players' : 'teams'} match.
            </div>
            <button
              type="button"
              onClick={() => {
                setSearch('')
                update({ team: null, qualifiedOnly: false, filters: [] })
              }}
              className="h-7 cursor-pointer rounded-[var(--lg-pill)] bg-cobalt px-3 text-[12.5px] font-semibold text-on-cobalt"
            >
              Reset filters
            </button>
          </div>
        )}
      </div>

      <footer className="flex shrink-0 items-start justify-between gap-4 text-[12px] text-fg-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-3">
            <span>
              <span className="font-semibold text-fg">{rows.length.toLocaleString('en-US')}</span>{' '}
              {rowWords(entity, rows.length)} · sorted by {sortLabel} · {modeWords(board.mode)}
            </span>
          </div>
          {notice && <div className="truncate text-fg-2">{notice}</div>}
          {leftOut && (
            <div className="truncate text-fg-2" data-left-out="" title={leftOut}>
              {leftOut}
            </div>
          )}
          {fquery && filterNote(result, board.filters ?? [], itemOf, entity) && (
            <div className="truncate text-fg-2" data-filter-note="">
              {filterNote(result, board.filters ?? [], itemOf, entity)}
            </div>
          )}
          {unlisted && (
            <div className="truncate text-fg-2" data-unlisted="">
              {unlisted}
            </div>
          )}
          {result?.notes.map((n) => (
            <div key={n} className="truncate">
              {n}
            </div>
          ))}
        </div>
        <HeatLegend />
      </footer>
    </div>
  )
}

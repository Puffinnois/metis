import { useRef } from 'react'
import { FavouriteMark } from '@/components/stats/FavouriteStar'
import { HomeFavourites } from '@/components/stats/HomeFavourites'
import { leadScope } from '@/lib/stats/marks'
import type { NavLocation } from '@/lib/navHistory'
import { BandSwitch, LeagueBand } from '@/components/stats/LeagueBand'
import { PlayerHeadshot } from '@/components/pictures/PlayerHeadshot'
import { TeamLogo } from '@/components/pictures/TeamLogo'
import { favouriteEdge, useFavourites } from '@/lib/stats/favourites'
import type { FavouriteKind } from '@shared/favourites'
import { ScopeBar } from '@/components/stats/ScopeBar'
import { MetricHover } from '@/components/stats/MetricCard'
import { DoorMode, MetricDoor } from '@/components/stats/Doorway'
import { askOnHome } from '@/lib/stats/jump'
import {
  BOARD_ROWS,
  BOARDS,
  boardQuery,
  boardView,
  perGameQualifier,
  type BoardDef,
  type BoardRow
} from '@/lib/stats/boards'
import { homeWord, leaderLine, teamsByCode } from '@/lib/stats/home'
import { useScreenState } from '@/lib/stats/session'
import { scopeLabel, seasonOf, type StatsScope } from '@/lib/stats/scope'
import { useLeague } from '@/lib/stats/league'
import { useLinkRest } from '@/lib/linkRest'
import { useSlowMark, useStatsQuery, type StatsData } from '@/lib/stats/useStats'
import { cn } from '@/lib/utils'
import type { LeagueId } from '@shared/leagues'
import type { MetricInfo, StatsTeam, StatsView } from '@shared/stats/types'

// Everything here reads the league's style from the root (D58): `--lg-*` in main.css.
const DISPLAY = 'lg-display'
const CARD_RULE = 'max(1px, calc(var(--lg-rule) - 0.5px)) solid var(--line)'

/**
 * The logo's accessible name and title: on a team board the team's code, which the row no longer
 * writes beside the name; on a player's row their team's name.
 */
function logoName(row: BoardRow, entity: FavouriteKind, team: StatsTeam | undefined): string {
  return entity === 'team' ? (row.team ?? row.name) : (team?.name ?? row.team ?? '')
}

function LeaderRow({
  row,
  entity,
  league,
  team,
  onOpen
}: {
  row: BoardRow
  entity: FavouriteKind
  league: LeagueId
  team: StatsTeam | undefined
  onOpen: () => void
}): React.JSX.Element {
  const favourite = useFavourites().isFavourite(entity, row.id)
  const rest = useLinkRest({ kind: entity, id: row.id, league })
  const logo = (size: number, tile: boolean): React.JSX.Element => (
    <TeamLogo
      league={league}
      teamId={entity === 'team' ? row.id : (team?.id ?? null)}
      name={logoName(row, entity, team)}
      code={row.team}
      size={size}
      tile={tile}
    />
  )
  return (
    <button
      type="button"
      {...rest}
      onClick={onOpen}
      className={cn(
        'mx-[-16px] mt-2 mb-1.5 grid w-[calc(100%+32px)] cursor-pointer grid-cols-[58px_minmax(0,1fr)] items-center gap-x-3.5 px-4 py-2.5 text-left hover:bg-hover',
        favouriteEdge(favourite)
      )}
      style={{
        backgroundImage:
          'linear-gradient(90deg, color-mix(in oklab, var(--lg-accent-ink) var(--lg-lead-wash), transparent), transparent 78%)'
      }}
    >
      {entity === 'team' ? (
        logo(58, false)
      ) : (
        <PlayerHeadshot
          league={league}
          playerId={row.id}
          name={row.name}
          size={58}
          badge={row.team ? logo(26, true) : undefined}
        />
      )}
      <span className="flex min-w-0 flex-col gap-[3px]">
        {/* The chip drops under a wide value rather than being cut at the card's edge. */}
        <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <span
            className={cn(DISPLAY, 'leading-[0.92] text-[var(--lg-accent-figure)]')}
            style={{ fontSize: 'var(--lg-lead-figure)' }}
          >
            {row.value}
          </span>
          <span
            className="lg-skew inline-flex h-5 flex-none items-center rounded-[var(--lg-pill)] px-2 text-[10.5px] font-bold tracking-[0.04em] whitespace-nowrap"
            style={{
              backgroundColor: 'var(--lg-accent)',
              backgroundImage: 'var(--lg-gloss)',
              color: 'var(--lg-on-accent)'
            }}
          >
            <span className="lg-unskew">League leader</span>
          </span>
        </span>
        <span
          className="flex min-w-0 items-center gap-[5px] leading-[1.15]"
          style={{
            fontFamily: 'var(--lg-name-font)',
            fontWeight: 'var(--lg-name-weight)',
            textTransform: 'var(--lg-name-case)' as React.CSSProperties['textTransform'],
            fontSize: 'var(--lg-lead-name)'
          }}
        >
          <FavouriteMark kind={entity} id={row.id} on={favourite} />
          <span className="truncate">{row.name}</span>
        </span>
        {entity !== 'team' && (
          <span className="truncate text-[11.5px] text-fg-3">{leaderLine(row.team, team)}</span>
        )}
      </span>
    </button>
  )
}

function Row({
  row,
  entity,
  league,
  team,
  onOpen
}: {
  row: BoardRow
  entity: FavouriteKind
  league: LeagueId
  team: StatsTeam | undefined
  onOpen: () => void
}): React.JSX.Element {
  // A favourite keeps its rank and figure; the gold is the edge and the mark (T1601.2).
  const favourite = useFavourites().isFavourite(entity, row.id)
  const rest = useLinkRest({ kind: entity, id: row.id, league })
  return (
    <button
      type="button"
      {...rest}
      onClick={onOpen}
      className={cn(
        'mx-[-16px] grid w-[calc(100%+32px)] cursor-pointer grid-cols-[16px_20px_minmax(0,1fr)_auto] items-center gap-x-[9px] border-t border-line-2 px-4 py-[5px] text-left hover:bg-hover',
        favouriteEdge(favourite)
      )}
    >
      <span className="text-right text-[11.5px] text-fg-3">{row.rank}</span>
      <span
        className="flex size-5 items-center justify-center rounded-[4px]"
        style={{ background: 'var(--lg-tile)' }}
      >
        <TeamLogo
          league={league}
          teamId={entity === 'team' ? row.id : (team?.id ?? null)}
          name={logoName(row, entity, team)}
          code={row.team}
          size={16}
        />
      </span>
      <span className="flex min-w-0 items-center gap-[5px] text-[13px] leading-[1.15] font-medium">
        <FavouriteMark kind={entity} id={row.id} on={favourite} />
        <span className="truncate">{row.name}</span>
        {row.team && row.team !== row.name && entity !== 'team' && (
          <span className="shrink-0 text-[11px] text-fg-3">{row.team}</span>
        )}
      </span>
      <span className={cn(DISPLAY, 'leading-none')} style={{ fontSize: 'var(--lg-row-figure)' }}>
        {row.value}
      </span>
    </button>
  )
}

function Board({
  board,
  data,
  scope,
  perGame,
  teams,
  onOpen
}: {
  board: BoardDef
  data: StatsData
  scope: StatsScope
  perGame: boolean
  teams: Map<string, StatsTeam>
  onOpen: (board: BoardDef, rowId: string | null) => void
}): React.JSX.Element {
  const league = useLeague().id
  const info = data.byId.get(board.metric)
  const { result, loading, error } = useStatsQuery(
    info ? boardQuery(board, scope, perGame, info.aggregation) : null,
    data.version
  )
  const view = result && info ? boardView(result, info, perGame) : null
  const rowsBox = useRef<HTMLDivElement>(null)
  useSlowMark(rowsBox, loading && view !== null)
  return (
    <section
      className="relative flex min-w-0 flex-col overflow-hidden bg-panel px-4 pt-[13px] pb-2"
      style={{ border: CARD_RULE, borderRadius: 'var(--lg-radius)' }}
    >
      <div className="flex items-baseline gap-2">
        {/* The title clips nothing itself, so the focus ring drawn round its doorway shows whole (the
            card's padding holds it); the name inside is what is cut, with an ellipsis, when long. */}
        <h2
          className={cn(DISPLAY, 'm-0 flex min-w-0 items-baseline leading-none')}
          style={{ fontSize: 'var(--lg-h2)' }}
        >
          {board.entity === 'team' && <span className="mr-[0.25em] shrink-0 text-fg-3">Teams</span>}
          {/* The plain name, the Glossary's card on hover (its abbreviation and formula), and the
              statistic's doorway on a click or Enter (T1910). */}
          {info ? (
            <MetricHover info={info}>
              {/* Drawn as the title was: only the pointer and the focus ring are added. Its own line
                  box a little taller than the face, so the cut never takes a descender. */}
              <MetricDoor
                info={info}
                subject={null}
                className="-my-[3px] block min-w-0 truncate py-[3px] no-underline"
              >
                {board.title}
              </MetricDoor>
            </MetricHover>
          ) : (
            <span className="min-w-0 truncate">{board.title}</span>
          )}
        </h2>
        {view?.sub && <span className="text-[11.5px] whitespace-nowrap text-fg-3">{view.sub}</span>}
        <button
          type="button"
          title="Open the full board"
          aria-label={`Open the full ${board.title} board`}
          onClick={() => onOpen(board, null)}
          className="ml-auto shrink-0 cursor-pointer text-[12px] font-semibold whitespace-nowrap text-[var(--lg-second-ink)] hover:underline"
        >
          All →
        </button>
      </div>
      <div
        aria-hidden="true"
        className="mt-2 flex-col gap-[3px]"
        style={{ display: 'var(--lg-paint)' }}
      >
        <div className="mb-[3px] h-[3px] bg-[var(--lg-structure)]" />
        <div className="h-[3px] bg-[var(--lg-structure)]" />
      </div>
      {/* The rows stay while the next arrive; dimmed only for a slow read (D58, T1909). */}
      <div ref={rowsBox} className="flex flex-col data-[slow]:opacity-60">
        {error ? (
          <div className="py-6 text-center text-[12.5px] text-bad">{error}</div>
        ) : !view ? (
          Array.from({ length: BOARD_ROWS }, (_, i) => (
            <div key={i} className={cn('flex items-center', i === 0 ? 'h-[82px]' : 'h-[31px]')}>
              <div className="h-2.5 w-full animate-pulse rounded-sm bg-panel-2" />
            </div>
          ))
        ) : view.rows.length === 0 ? (
          <div className="py-6 text-center text-[12.5px] text-fg-3">Nobody qualifies</div>
        ) : (
          view.rows.map((r) => {
            const Shown = r.lead ? LeaderRow : Row
            return (
              <Shown
                key={r.id}
                row={r}
                entity={board.entity}
                league={league}
                team={r.team ? teams.get(r.team) : undefined}
                onOpen={() => onOpen(board, r.id)}
              />
            )
          })
        )}
      </div>
    </section>
  )
}

/**
 * Questions as chips (T1910): those the league can be asked about a statistic none of the home's boards
 * shows (`askOnHome`). A chip opens the jump box with the question asked, answered there with the
 * board's own first five at the league's default scope, the board one Enter away.
 */
function HomeQuestions({
  byId,
  onAsk
}: {
  byId: ReadonlyMap<string, MetricInfo>
  onAsk?: (text: string) => void
}): React.JSX.Element | null {
  const asked = askOnHome(
    byId,
    BOARDS.map((b) => b.metric)
  )
  if (!onAsk || asked.length === 0) return null
  return (
    <nav
      aria-label="Ask"
      data-home-questions=""
      className="flex flex-wrap items-center gap-1.5 px-8 pt-[18px]"
    >
      <span className="mr-1 text-[12px] font-semibold text-fg-3">Ask</span>
      {asked.map((q) => (
        <button
          key={q.id}
          type="button"
          data-question={q.id}
          onClick={() => onAsk(q.ask)}
          className="inline-flex h-7 cursor-pointer items-center rounded-[var(--lg-pill)] border border-line bg-panel px-3 text-[12.5px] text-fg-2 hover:bg-hover hover:text-fg"
        >
          {q.ask}
        </button>
      ))}
    </nav>
  )
}

/**
 * The home (D58, T1905): the scope row; the league's band with its word, the scope, the figures switch
 * and the saved views; the reader's favourites of the league (T1912); then eight boards, the leader of
 * each with their picture. A board's "All →"
 * opens the full leaderboard, a row its dashboard.
 */
export function StatsHome({
  data,
  scope,
  onScope,
  views,
  onOpenBoard,
  onOpenView,
  onOpenPage,
  onAsk
}: {
  data: StatsData
  scope: StatsScope
  onScope: (scope: StatsScope) => void
  views: StatsView[]
  onOpenBoard: (board: BoardDef, rowId: string | null, perGame: boolean) => void
  onOpenView: (view: StatsView) => void
  /** A favourite's page or game, from the row of the reader's favourites (T1912). */
  onOpenPage?: (to: NavLocation) => void
  /** A question chip: the jump box, opened with it asked and answered in place (T1910). */
  onAsk?: (text: string) => void
}): React.JSX.Element {
  const [perGame, setPerGame] = useScreenState('home', 'perGame', true)
  const league = useLeague()
  const teams = teamsByCode(seasonOf(data.seasons, scope.season))
  const chip = 'inline-flex h-7 cursor-pointer items-center rounded-[var(--lg-pill)] px-3'
  // The home's Totals switch goes with a statistic's L door, as with "All →" (T1910).
  return (
    <DoorMode mode={perGame ? 'perGame' : 'raw'}>
      <div className="flex flex-col">
        <div className="border-b border-line-2 bg-paper px-5 py-2">
          <ScopeBar scope={scope} seasons={data.seasons} onChange={onScope} labelled />
        </div>
        <LeagueBand className="px-8 pt-6 pb-[22px]">
          <div data-hero-text="" className="flex min-w-0 flex-1 flex-wrap items-end gap-8">
            <h1
              className={cn(DISPLAY, 'm-0 max-w-[600px] leading-[0.84]')}
              style={{ fontSize: 'var(--lg-h1)' }}
            >
              {homeWord(league)}
            </h1>
            <div className="flex flex-col gap-[7px] pb-0.5">
              <div className={DISPLAY} style={{ fontSize: 'var(--lg-h3)' }}>
                The leaders · {scopeLabel(scope)}
              </div>
              {perGame && (
                <div className="text-[12.5px]" style={{ color: 'var(--lg-hero-sub)' }}>
                  {perGameQualifier(scope.season, league)}
                </div>
              )}
              <BandSwitch
                label="Totals or per game"
                className="mt-1"
                options={[
                  { value: true, label: 'Per game' },
                  { value: false, label: 'Totals' }
                ]}
                value={perGame}
                onChange={setPerGame}
              />
            </div>
            <div className="ml-auto flex max-w-[420px] flex-col items-end gap-2">
              {views.length > 0 && (
                <div className="text-[12px] font-semibold" style={{ color: 'var(--lg-hero-sub)' }}>
                  Saved views
                </div>
              )}
              <div className="flex flex-wrap justify-end gap-1.5 text-[13px]">
                {views.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onOpenView(v)}
                    className={cn(chip, 'font-medium hover:underline')}
                    style={{
                      background: 'var(--lg-hero-chip)',
                      border: '1px solid var(--lg-hero-line)',
                      color: 'var(--lg-hero-fg)'
                    }}
                  >
                    {v.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onOpenBoard(BOARDS[0], null, perGame)}
                  className={cn(chip, 'font-semibold hover:underline')}
                  style={{ color: 'var(--lg-hero-fg)' }}
                >
                  Full leaderboards →
                </button>
              </div>
            </div>
          </div>
        </LeagueBand>
        <HomeQuestions byId={data.byId} onAsk={onAsk} />
        <HomeFavourites
          league={league.id}
          season={scope.season}
          leadsIn={leadScope(scope, league)}
          version={data.version}
          byId={data.byId}
          onOpenPage={onOpenPage}
        />
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(272px,100%),1fr))] gap-4 px-8 pt-[18px] pb-7">
          {BOARDS.map((b) => (
            <Board
              key={b.key}
              board={b}
              data={data}
              scope={scope}
              perGame={perGame}
              teams={teams}
              onOpen={(board, rowId) => onOpenBoard(board, rowId, perGame)}
            />
          ))}
        </div>
      </div>
    </DoorMode>
  )
}

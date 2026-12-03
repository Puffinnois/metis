import { FavouriteMark } from '@/components/stats/FavouriteStar'
import { PlayerHeadshot } from '@/components/pictures/PlayerHeadshot'
import { TeamLogo } from '@/components/pictures/TeamLogo'
import { favouriteEdge, useFavourites } from '@/lib/stats/favourites'
import type { FavouriteKind } from '@shared/favourites'
import { ScopeBar } from '@/components/stats/ScopeBar'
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
import { useStatsQuery, type StatsData } from '@/lib/stats/useStats'
import { cn } from '@/lib/utils'
import type { LeagueId } from '@shared/leagues'
import type { StatsTeam, StatsView } from '@shared/stats/types'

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
        <span className="flex items-baseline gap-2.5">
          <span
            className={cn(DISPLAY, 'leading-[0.92] text-[var(--lg-accent-figure)]')}
            style={{ fontSize: 'var(--lg-lead-figure)' }}
          >
            {row.value}
          </span>
          <span
            className="lg-skew inline-flex h-5 items-center rounded-[var(--lg-pill)] px-2 text-[10.5px] font-bold tracking-[0.04em] whitespace-nowrap"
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
  return (
    <button
      type="button"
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
  return (
    <section
      className="relative flex min-w-0 flex-col overflow-hidden bg-panel px-4 pt-[13px] pb-2"
      style={{ border: CARD_RULE, borderRadius: 'var(--lg-radius)' }}
    >
      <div className="flex items-baseline gap-2">
        <h2
          className={cn(DISPLAY, 'm-0 truncate leading-none')}
          style={{ fontSize: 'var(--lg-h2)' }}
          title={info?.description}
        >
          {board.entity === 'team' && <span className="text-fg-3">Teams </span>}
          {board.title}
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
      <div
        className={cn(
          'flex flex-col transition-opacity duration-150',
          loading && view && 'opacity-60'
        )}
      >
        {error ? (
          <div className="py-6 text-center text-[12.5px] text-bad">{error}</div>
        ) : !view ? (
          Array.from({ length: BOARD_ROWS }, (_, i) => (
            <div key={i} className={cn('flex items-center', i === 0 ? 'h-[82px]' : 'h-[31px]')}>
              <div className="h-2.5 w-full animate-pulse rounded bg-panel-2" />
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

/** The figures switch on the band: the band's own colours, the league's skew. */
function Figures({
  perGame,
  onChange
}: {
  perGame: boolean
  onChange: (perGame: boolean) => void
}): React.JSX.Element {
  return (
    <div
      role="radiogroup"
      aria-label="Totals or per game"
      className="lg-skew mt-1 inline-flex gap-[3px] self-start rounded-[var(--lg-pill)] p-[3px]"
      style={{ border: '1px solid var(--lg-hero-line)' }}
    >
      {[
        { on: perGame, value: true, label: 'Per game' },
        { on: !perGame, value: false, label: 'Totals' }
      ].map((o) => (
        <button
          key={o.label}
          type="button"
          role="radio"
          aria-checked={o.on}
          onClick={() => onChange(o.value)}
          className={cn(
            'group h-[30px] cursor-pointer rounded-[var(--lg-pill)] px-4 text-[13px] outline-none',
            o.on ? 'font-bold' : 'font-semibold'
          )}
          style={
            o.on
              ? {
                  backgroundColor: 'var(--lg-seg-on)',
                  backgroundImage: 'var(--lg-gloss)',
                  color: 'var(--lg-seg-on-fg)'
                }
              : { color: 'var(--lg-hero-fg)' }
          }
        >
          {/* The focus ring is the label's, set straight, never the skewed button's. */}
          <span className="lg-unskew rounded-[2px] outline-offset-2 group-focus-visible:outline-2 group-focus-visible:outline-[var(--lg-hero-fg)] group-focus-visible:outline-solid">
            {o.label}
          </span>
        </button>
      ))}
    </div>
  )
}

/**
 * The colleges' court lines on the band, drawn as if painted (D58). They have a box of their own at
 * the band's right, beside the text and clipped to it, so a line never passes behind a word at any
 * width of the window.
 */
function CourtPaint(): React.JSX.Element {
  const line = '3px solid rgb(255 255 255 / 0.85)'
  return (
    <div
      aria-hidden="true"
      data-court-paint=""
      className="pointer-events-none relative -mt-6 -mr-8 -mb-[22px] w-[230px] shrink-0 self-stretch overflow-hidden"
      style={{ display: 'var(--lg-hero-paint)' }}
    >
      <svg width="0" height="0" className="absolute">
        <filter id="lg-paint-edge" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.85"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="2.5"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>
      <div className="absolute inset-0" style={{ filter: 'url(#lg-paint-edge)' }}>
        <div
          className="absolute top-[30px] right-[-3px] h-[110px] w-[140px]"
          style={{ border: line, borderRight: 0 }}
        />
        <div
          className="absolute top-[30px] right-[82px] size-[110px] rounded-full"
          style={{ border: line }}
        />
        <div
          className="absolute top-[-170px] right-[-250px] size-[470px] rounded-full"
          style={{ border: line }}
        />
      </div>
    </div>
  )
}

/**
 * The home (D58, T1905): the scope row; the league's band with its word, the scope, the figures switch
 * and the saved views; then eight boards, the leader of each with their picture. A board's "All →"
 * opens the full leaderboard, a row its dashboard.
 */
export function StatsHome({
  data,
  scope,
  onScope,
  views,
  onOpenBoard,
  onOpenView
}: {
  data: StatsData
  scope: StatsScope
  onScope: (scope: StatsScope) => void
  views: StatsView[]
  onOpenBoard: (board: BoardDef, rowId: string | null, perGame: boolean) => void
  onOpenView: (view: StatsView) => void
}): React.JSX.Element {
  const [perGame, setPerGame] = useScreenState('home', 'perGame', true)
  const league = useLeague()
  const teams = teamsByCode(seasonOf(data.seasons, scope.season))
  const chip = 'inline-flex h-7 cursor-pointer items-center rounded-[var(--lg-pill)] px-3'
  return (
    <div className="flex flex-col">
      <div className="border-b border-line-2 bg-paper px-5 py-2">
        <ScopeBar scope={scope} seasons={data.seasons} onChange={onScope} labelled />
      </div>
      <header
        className="relative overflow-hidden px-8 pt-6 pb-[22px]"
        style={{ color: 'var(--lg-hero-fg)', borderBottom: 'var(--lg-hero-rule)' }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-[-6px] bottom-0"
          style={{ background: 'var(--lg-hero-bg)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'var(--lg-hero-gloss)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-[30%] bg-[linear-gradient(105deg,transparent_15%,rgb(255_255_255/0.24)_50%,transparent_85%)]"
          style={{
            display: 'var(--lg-hero-sheen)',
            opacity: 'var(--motion-travel)',
            animation: 'lg-sheen var(--motion-chart) var(--motion-ease-out) 160ms 1 both'
          }}
        />
        <div className="relative flex gap-6">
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
              <Figures perGame={perGame} onChange={setPerGame} />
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
          <CourtPaint />
        </div>
      </header>
      <div
        aria-hidden="true"
        className="flex-col gap-0.5"
        style={{ display: 'var(--lg-hero-ribbon)' }}
      >
        <div className="mb-0.5 h-[3px] bg-[#c8102e]" />
        <div className="h-[3px] bg-[color-mix(in_oklab,#1d428a_50%,white)]" />
      </div>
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
  )
}

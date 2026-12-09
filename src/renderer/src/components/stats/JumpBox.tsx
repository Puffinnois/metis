import { useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { Dialog } from 'radix-ui'
import { Search } from 'lucide-react'
import type { BackItem } from '@/components/stats/HistoryButtons'
import {
  ANSWER_AHEAD_MS,
  ANSWER_ROWS,
  answerFor,
  answerNote,
  answerRows,
  NO_ROWS,
  readAnswerAhead
} from '@/lib/stats/answer'
import {
  askFirst,
  isJumpKey,
  JUMP_MIN,
  jumpFind,
  jumpRows,
  questionsFor,
  type Found,
  type Hit
} from '@/lib/stats/jump'
import { searchKey } from '@/lib/stats/leaderboard'
import { playerIndex } from '@/lib/stats/playerSearch'
import { defaultScope, typeLabel, emptyScreenNote } from '@/lib/stats/scope'
import { currentLeague, seasonLabel } from '@/lib/stats/league'
import { usePlayerIndex, useStatsQuery, type StatsData } from '@/lib/stats/useStats'
import { OVERLAYS } from '@/lib/overlays'
import { cn } from '@/lib/utils'
import type { Question } from '@shared/stats/catalogue/questions'
import type { LeaderboardBoard, StatsResult, StatsTeam } from '@shared/stats/types'
import type { ExploreTab } from '@/lib/stats/explore'
import type { StatsScreen } from '@/lib/stats/screens'
import { noteNav } from '@/lib/navCause'

/*
 * The jump box (T1910, D59): Ctrl+K from anywhere, a player, team, statistic or screen of the league on
 * show by a few letters, and a question in plain words answered in place with the board's own first
 * five. It opens nothing by itself and is no undo step: what it opens is a page, and Back returns.
 * Escape closes it and gives the focus back where it was (the dialog's own focus scope).
 */

export interface JumpActions {
  onOpenPlayer: (id: string, season: number) => void
  onOpenTeam: (id: string) => void
  onOpenScreen: (screen: StatsScreen, exploreTab?: ExploreTab) => void
  /** A statistic: its board, sorted by it, in the scope on show; its Glossary entry if the league lacks it. */
  onOpenMetric: (id: string) => void
  /** The answer's board, read in the league's default scope, so the board shows the very five. */
  onOpenAnswer: (board: LeaderboardBoard) => void
  /** The Glossary, searched for the words typed. */
  onSearchGlossary: (text: string) => void
  /** A page of Back's list. */
  onGo: (index: number) => void
}

interface JumpBoxProps extends JumpActions {
  data: StatsData
  /** Back's list, the newest first: the box lists the league's before anything is typed. */
  recent: readonly BackItem[]
}

/** An option of the list: what the arrows walk, what Enter takes. */
type Option =
  | { kind: 'answer'; key: string }
  | { kind: 'hit'; key: string; hit: Hit }
  | { kind: 'question'; key: string; question: Question }
  | { kind: 'recent'; key: string; item: BackItem }
  | { kind: 'glossary'; key: string }

const NO_TEAMS: StatsTeam[] = []

/** What the shell may ask of the box: open it with a question already asked (a home chip). */
export interface JumpHandle {
  ask: (text: string) => void
}

/**
 * How long the text rests before the live region speaks: one message for what was typed, never one
 * for each keystroke on the way ("w", "wh", "who b" to "who blocks").
 */
export const LIVE_REST_MS = 500

/** The element holding the focus, unless it is in the box: Ctrl+K inside the open box opens nothing new. */
function focusOutsideBox(): HTMLElement | null {
  const at = document.activeElement
  return at instanceof HTMLElement && !at.closest('[data-jump-box]') ? at : null
}

/** Pages of Back's list shown before anything is typed. */
const RECENT_ROWS = 5

/**
 * The box and its key. Its open state is its own, so opening it draws the box alone, not the screen
 * under it. Ctrl+K opens it from anywhere, a text field included, unless another dialog holds the
 * window (Settings, a confirmation): the box does not stack over one.
 */
export function JumpBox({
  ref,
  ...props
}: JumpBoxProps & { ref?: React.Ref<JumpHandle> }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  // The box closed because it opened something, not dismissed: the focus is not given back.
  const went = useRef(false)
  // What held the focus when the box opened, given back when it is dismissed. Radix's dialog gives the
  // focus to its trigger, and the box has none (Ctrl+K and the home's chips open it), so on its own the
  // focus fell to the page on every close.
  const from = useRef<HTMLElement | null>(null)
  // The text the box opens with: empty from Ctrl+K, a question from a home chip.
  const [first, setFirst] = useState('')
  useImperativeHandle(
    ref,
    () => ({
      ask: (text) => {
        from.current = focusOutsideBox() ?? from.current
        setFirst(text)
        setOpen(true)
      }
    }),
    []
  )
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!isJumpKey(e)) return
      const other = document.querySelector(OVERLAYS)
      if (other && !other.closest('[data-jump-box]')) return
      e.preventDefault()
      e.stopPropagation()
      from.current = focusOutsideBox() ?? from.current
      setFirst('')
      setOpen(true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim" data-jump-scrim="" />
        <Dialog.Content
          data-jump-box=""
          aria-describedby={undefined}
          onCloseAutoFocus={(e) => {
            // Dismissed (Escape, a click outside), the focus goes back where it was. Closed by what it
            // opened (a page, a board, a screen), it is left on the page (the body), never on the
            // control it came from, where a key still going would act.
            e.preventDefault()
            const back = from.current
            from.current = null
            if (!went.current && back?.isConnected) back.focus({ preventScroll: true })
            went.current = false
          }}
          className="fixed top-[12vh] left-1/2 z-50 flex max-h-[76vh] w-[600px] max-w-[calc(100vw-32px)] -translate-x-1/2 flex-col overflow-hidden rounded-[12px] bg-panel text-fg shadow-[0_0_0_1px_var(--line),0_16px_40px_var(--shadow-c)] outline-none"
        >
          <Dialog.Title className="sr-only">Jump to</Dialog.Title>
          {/* Built while open only, so each opening starts empty. */}
          {open && (
            <JumpBody
              {...props}
              first={first}
              onClose={() => {
                went.current = true
                setOpen(false)
              }}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function JumpBody({
  data,
  recent,
  first,
  onClose,
  ...actions
}: JumpBoxProps & { first: string; onClose: () => void }): React.JSX.Element {
  const league = currentLeague()
  const listId = useId()
  const [text, setText] = useState(first)
  // The option the reader walked to (an arrow key or the pointer), by its key, so rows arriving above
  // it (the players' index read, the answer coming or going) never move the highlight onto another.
  // Null is the first option, whatever comes first: until the reader moves, rows arriving may take
  // the first place, as the players do over a question's answer for a name (B2).
  const [chosen, setChosen] = useState<string | null>(null)
  // Where the pointer was last seen over the list: null until it is, so a first move only notes it.
  const pointer = useRef<{ x: number; y: number } | null>(null)
  const list = useRef<HTMLDivElement | null>(null)
  const index = usePlayerIndex(true, data.version)
  const players = useMemo(() => (index.value ? playerIndex(index.value) : null), [index.value])
  const teams = data.seasons[0]?.teams ?? NO_TEAMS
  const typed = text.trim() !== ''
  const found = useMemo(
    () =>
      jumpFind(text, { index: players, teams, catalogue: data.catalogue, byId: data.byId, league }),
    [text, players, teams, data.catalogue, data.byId, league]
  )
  const scope = useMemo(() => defaultScope(data.seasons, data.status), [data.seasons, data.status])
  // A league with no tables yet (off, or its first load still running) has nothing to find or answer:
  // the box says what its empty screens say, never that it is reading or that a stat is not recorded.
  const noStats =
    data.status && (data.status.noData || !data.status.builtAt)
      ? emptyScreenNote(data.status, league)
      : null
  // No answer is built before the catalogue is read: with no metric known, every question would read
  // "Not recorded for the …", true of none. The box says it is reading, or why the read failed.
  const catalogueRead = data.catalogue.length > 0
  const answer = useMemo(
    () =>
      found.question && !noStats && catalogueRead
        ? answerFor(found.question, data.catalogue, data.byId, scope, league)
        : null,
    [found.question, noStats, catalogueRead, data.catalogue, data.byId, scope, league]
  )
  const read = useStatsQuery(answer?.kind === 'board' ? answer.query : null, data.version, {
    keepLast: false
  })
  const asked = useMemo(() => questionsFor(data.byId), [data.byId])
  const offered = useMemo(() => askFirst(data.byId), [data.byId])
  const also = useMemo(
    () =>
      found.question
        ? asked.filter((q) => q.category === found.question?.category && q !== found.question)
        : [],
    [asked, found.question]
  )
  const mine = recent.filter((r) => r.league === league.id).slice(0, RECENT_ROWS)

  const answerOptions: Option[] = [
    ...(answer?.kind === 'board' ? [{ kind: 'answer' as const, key: 'answer' }] : []),
    ...also.map((q) => ({ kind: 'question' as const, key: `q:${q.id}`, question: q })),
    ...(found.noMatch ? [{ kind: 'glossary' as const, key: 'glossary' }] : [])
  ]
  const hitOptions: Option[] = jumpRows(found).map((hit) => ({
    kind: 'hit' as const,
    key: `${hit.kind}:${hit.id}`,
    hit
  }))
  // While the players are still being read, a question not matched by a whole phrase of two or more
  // of its words may yet be a name ("Miles Bridges" typed before the index is in): its answer is not
  // first and its missing note is not shown until the players are read (C2).
  const readingNames = index.loading && found.players.rows.length === 0
  const held = typed && found.question !== null && !found.surely && readingNames
  const options: Option[] = typed
    ? found.namesFirst || held
      ? [...hitOptions, ...answerOptions]
      : [...answerOptions, ...hitOptions]
    : [
        ...mine.map((item) => ({ kind: 'recent' as const, key: `r:${item.index}`, item })),
        ...offered.map((q) => ({ kind: 'question' as const, key: `q:${q.id}`, question: q }))
      ]
  const kept = chosen === null ? -1 : options.findIndex((o) => o.key === chosen)
  // The option walked to gone (a new text, the rows read again): the highlight is the first option
  // again, and forgets it, so the option coming back later does not pull the highlight to it.
  if (chosen !== null && kept < 0) setChosen(null)
  // Until the reader moves the highlight, it rests on the first option, except where Enter must not
  // act on its own: with no text (the recent pages and the questions offered, ruling (a)), and while
  // a held answer is all there is (C2). There nothing is highlighted, and Enter does nothing.
  const at = kept >= 0 ? kept : !typed || (held && hitOptions.length === 0) ? -1 : 0
  const activeKey = options[at]?.key ?? null
  const highlighted = options[at]?.kind === 'question' ? options[at].question : null

  // A question the highlight rests on is read ahead (T1910), so asking it finds its five kept. A walk
  // past it sends nothing: the read waits for the rest.
  useEffect(() => {
    if (!highlighted || data.catalogue.length === 0) return
    const a = answerFor(highlighted, data.catalogue, data.byId, scope, league)
    if (a.kind !== 'board') return
    const timer = setTimeout(
      () => readAnswerAhead(league.id, data.version, a.query),
      ANSWER_AHEAD_MS
    )
    return () => clearTimeout(timer)
  }, [highlighted, data.catalogue, data.byId, data.version, scope, league])

  // The option walked to stays in view.
  useEffect(() => {
    if (!activeKey) return
    list.current
      ?.querySelector<HTMLElement>(`[data-option="${CSS.escape(activeKey)}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [activeKey])

  // A new text starts the walk at its first option: the answer, when there is one.
  const ask = (next: string): void => {
    setText(next)
    setChosen(null)
  }
  const take = (o: Option): void => {
    // Asking a listed question answers it here; everything else opens a page and closes the box.
    if (o.kind === 'question') {
      ask(o.question.ask)
      return
    }
    noteNav(`box ${o.kind === 'hit' ? o.hit.kind : o.kind} "${text}"`)
    onClose()
    if (o.kind === 'answer') {
      if (answer?.kind === 'board') actions.onOpenAnswer(answer.board)
    } else if (o.kind === 'glossary') actions.onSearchGlossary(text.trim())
    else if (o.kind === 'recent') actions.onGo(o.item.index)
    else {
      const h = o.hit
      if (h.kind === 'player') actions.onOpenPlayer(h.id, h.season)
      else if (h.kind === 'team') actions.onOpenTeam(h.id)
      else if (h.kind === 'metric') actions.onOpenMetric(h.id)
      else actions.onOpenScreen(h.screen, h.exploreTab)
    }
  }

  const onKeyDown = (e: React.KeyboardEvent): void => {
    // A key that ends or walks an input method's composition is the input method's, not the box's.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (options.length === 0) return
      const by = e.key === 'ArrowDown' ? 1 : -1
      const next =
        at < 0 ? (by > 0 ? 0 : options.length - 1) : (at + by + options.length) % options.length
      setChosen(options[next].key)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const o = at < 0 ? undefined : options[at]
      if (o) take(o)
    }
  }

  // Only a pointer that moved chooses: rows shifting under a resting pointer (the players read, the
  // answer arriving) send a move at the same place, which leaves the highlight where it was (C8).
  const onListPointer = (e: React.PointerEvent): void => {
    const was = pointer.current
    pointer.current = { x: e.clientX, y: e.clientY }
    if (!was || (was.x === e.clientX && was.y === e.clientY)) return
    const key = (e.target as Element).closest<HTMLElement>('[data-option]')?.dataset.option
    if (key && key !== chosen) setChosen(key)
  }

  const optionProps = (o: Option): React.HTMLAttributes<HTMLElement> & Record<string, unknown> => ({
    id: `${listId}-${o.key}`,
    role: 'option',
    'aria-selected': o.key === activeKey,
    'data-option': o.key,
    'data-active': o.key === activeKey ? '' : undefined,
    onClick: () => take(o)
  })

  const seasonWords = seasonLabel(scope.season)
  const typeWords = typeLabel(scope.seasonType)
  const typedText = text.trim()
  // What is still being read, so a name not found yet is never said to be nothing: the players'
  // index, and the league's teams and statistics, which come with its seasons and catalogue after a
  // switch.
  const reading = [
    index.loading && found.players.rows.length === 0 && 'players',
    (data.seasons.length === 0 || !catalogueRead) &&
      !data.error &&
      !noStats &&
      'teams and statistics'
  ].filter((w): w is string => !!w)
  const readingWords =
    reading.length > 0 && typedText.length >= JUMP_MIN
      ? `Reading the ${reading.length > 1 ? 'players, teams and statistics' : reading[0]}…`
      : null
  // A name typed comes before a question's answer (B4): a real answer goes after the names, and one the
  // league cannot give is not shown at all, since the reader asked for a name.
  const missing = typed && answer?.kind === 'missing' && !found.namesFirst && !held ? answer : null
  const dataError = !noStats && data.error ? data.error : null
  const indexError = !noStats && index.error ? `Players could not be read: ${index.error}` : null
  const nothing =
    typed &&
    !noStats &&
    !found.question &&
    !found.noMatch &&
    jumpRows(found).length === 0 &&
    searchKey(typedText).length >= JUMP_MIN &&
    reading.length === 0 &&
    !dataError &&
    !indexError
  const nothingWords = nothing ? `Nothing in the ${league.name} by that name.` : null
  const noMatchWords = found.noMatch ? `No question in the list matches “${typedText}”.` : null
  // The answer's statistic and its leader, once read: the highlighted option's name changing from
  // "Reading." is not read again, so the live region says it (B6).
  const answerRead =
    answer?.kind === 'board' && read.result
      ? answerRows(read.result, answer.board, answer.metric, answer.query)
      : null
  const answerWords =
    answer?.kind === 'board' && answerRead
      ? `Answer: ${answer.metric.label}. ${
          answerRead.length ? `${answerRead[0].name} leads with ${answerRead[0].value}.` : NO_ROWS
        }`
      : null
  // What a screen reader hears of the box's state, politely, once the text has rested: the options are
  // walked, this is the state around them.
  const liveNow =
    noStats ??
    dataError ??
    (typed
      ? [
          missing ? missing.reason : null,
          answerWords,
          indexError,
          readingWords,
          noMatchWords,
          nothingWords,
          options.length > 0
            ? `${options.length} ${options.length === 1 ? 'result' : 'results'}.`
            : null
        ]
          .filter(Boolean)
          .join(' ')
      : '')
  const [live, setLive] = useState('')
  // The timer is the effect's: cleared on each change, when the box closes, and with a league switch,
  // which builds the shell (and the box) again.
  useEffect(() => {
    const timer = setTimeout(() => setLive(liveNow), LIVE_REST_MS)
    return () => clearTimeout(timer)
  }, [liveNow, league.id])

  const answerPart = (
    <>
      {answer?.kind === 'board' && (
        <AnswerBlock
          answer={answer}
          result={read.result}
          error={read.error}
          seasonWords={seasonWords}
          typeWords={typeWords}
          optionProps={optionProps(options.find((x) => x.kind === 'answer')!)}
        />
      )}
      {also.length > 0 && (
        <div
          role="group"
          aria-label="Also"
          className="flex flex-wrap items-center gap-1.5 border-b border-line-2 px-3.5 pt-1 pb-2.5"
        >
          <span
            aria-hidden="true"
            className="text-[10.5px] font-medium tracking-[0.04em] text-fg-3 uppercase"
          >
            Also
          </span>
          {also.map((q) => {
            const o = options.find((x) => x.key === `q:${q.id}`)!
            return (
              <span
                key={o.key}
                {...optionProps(o)}
                className="inline-flex h-[22px] cursor-pointer items-center rounded-[6px] bg-panel-2 px-2 text-[11.5px] data-[active]:shadow-[0_0_0_2px_var(--cobalt)]"
              >
                {q.ask}
              </span>
            )
          })}
        </div>
      )}
      {found.noMatch && (
        <div
          {...optionProps(options.find((x) => x.kind === 'glossary')!)}
          className="mx-1.5 my-1 cursor-pointer rounded-[6px] px-2 py-1 text-[12.5px] font-medium data-[active]:bg-sel"
        >
          Search the Glossary for “{typedText}” ↵
        </div>
      )}
    </>
  )
  const hitsPart = (
    <>
      {indexError ? (
        <Note bad data="data-index-error">
          {indexError}
        </Note>
      ) : (
        <Hits title="Players" found={found.players} options={options} props={optionProps} />
      )}
      <Hits title="Teams" found={found.teams} options={options} props={optionProps} />
      <Hits title="Statistics" found={found.metrics} options={options} props={optionProps} />
      <Hits title="Screens" found={found.screens} options={options} props={optionProps} />
    </>
  )

  return (
    <>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line-2 px-3.5">
        <Search aria-hidden="true" className="size-[15px] shrink-0 text-fg-3" />
        <input
          // eslint-disable-next-line jsx-a11y/no-autofocus -- The user just opened the jump box to type in it, so its input takes the focus.
          autoFocus
          type="text"
          role="combobox"
          aria-label={`Jump to a player, team, statistic or screen of the ${league.name}, or ask`}
          aria-expanded={options.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeKey ? `${listId}-${activeKey}` : undefined}
          value={text}
          onChange={(e) => ask(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={`A player, team, statistic or screen, or ask: “who blocks shots”`}
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-[14px] text-fg outline-none placeholder:text-fg-3"
        />
        <kbd className="shrink-0 rounded-[5px] px-1.5 py-0.5 font-sans text-[11px] text-fg-3 shadow-[0_0_0_1px_var(--line)]">
          Ctrl K
        </kbd>
      </div>
      <p role="status" aria-live="polite" className="sr-only" data-jump-live="">
        {live}
      </p>
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto pb-1.5">
        {/* The box's state stands outside the list, which holds options alone. */}
        {noStats && <NoStats note={noStats} />}
        {dataError && (
          <Note bad data="data-data-error">
            {dataError}
          </Note>
        )}
        {missing && <MissingAnswer answer={missing} />}
        {noMatchWords && <Note data="data-no-match">{noMatchWords}</Note>}
        <div id={listId} role="listbox" aria-label="Results" onPointerMove={onListPointer}>
          {!typed ? (
            <>
              {mine.length > 0 && (
                <Group title="Recent">
                  {mine.map((item) => {
                    const o = options.find((x) => x.key === `r:${item.index}`)!
                    return (
                      <Row key={o.key} {...optionProps(o)} name={item.title} detail={item.season} />
                    )
                  })}
                </Group>
              )}
              {offered.length > 0 && (
                <Group title="Ask">
                  {offered.map((q) => {
                    const o = options.find((x) => x.key === `q:${q.id}`)!
                    return <Row key={o.key} {...optionProps(o)} name={q.ask} detail="Answer here" />
                  })}
                </Group>
              )}
            </>
          ) : found.namesFirst ? (
            <>
              {hitsPart}
              {answerPart}
            </>
          ) : (
            <>
              {answerPart}
              {hitsPart}
            </>
          )}
        </div>
        {typed && readingWords && <Note data="data-reading">{readingWords}</Note>}
        {nothingWords && <Note data="data-nothing">{nothingWords}</Note>}
      </div>
      <div className="flex shrink-0 items-center gap-3 border-t border-line-2 px-3.5 py-1.5 text-[11px] text-fg-3">
        <span>↑↓ to move</span>
        <span>↵ to open</span>
        <span>Esc to close</span>
        <span className="ml-auto">In the {league.name}</span>
      </div>
    </>
  )
}

/** A line of the box's state, outside the list: reading, nothing found, an error. */
function Note({
  data,
  bad = false,
  children
}: {
  data: string
  bad?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <p
      {...{ [data]: '' }}
      className={cn('m-0 px-3.5 py-2 text-[12.5px]', bad ? 'text-bad' : 'text-fg-3')}
    >
      {children}
    </p>
  )
}

function NoStats({ note }: { note: string }): React.JSX.Element {
  return (
    <p
      className="m-0 border-b border-line-2 px-3.5 py-2.5 text-[12.5px] text-fg-2"
      data-no-stats=""
    >
      {note}
    </p>
  )
}

function Group({
  title,
  label,
  children
}: {
  title: string
  /** The group's name for a screen reader, when it says more than the title. */
  label?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div role="group" aria-label={label ?? title} className="pt-2">
      <div
        aria-hidden="true"
        className="px-3.5 pb-1 text-[10.5px] font-medium tracking-[0.04em] text-fg-3 uppercase"
      >
        {title}
      </div>
      {children}
    </div>
  )
}

function Row({
  name,
  short,
  detail,
  missing,
  ...rest
}: React.HTMLAttributes<HTMLElement> & {
  name: string
  short?: string
  detail?: string | null
  missing?: string | null
}): React.JSX.Element {
  return (
    <div
      {...rest}
      className="mx-1.5 flex cursor-pointer items-baseline gap-2 rounded-[6px] px-2 py-1.5 text-[13px] data-[active]:bg-sel"
    >
      <span className={cn('truncate', missing && 'text-fg-2')}>{name}</span>
      {short && short !== name && <span className="shrink-0 text-[11px] text-fg-3">{short}</span>}
      <span
        title={missing ?? undefined}
        className="ml-auto shrink-0 truncate pl-3 text-[11.5px] text-fg-3"
      >
        {missing ?? detail}
      </span>
    </div>
  )
}

function Hits({
  title,
  found,
  options,
  props
}: {
  title: string
  found: Found<Hit>
  options: Option[]
  props: (o: Option) => React.HTMLAttributes<HTMLElement>
}): React.JSX.Element | null {
  if (found.rows.length === 0) return null
  return (
    <Group
      title={title}
      label={found.more > 0 ? `${title}, ${found.more.toLocaleString('en-US')} more` : title}
    >
      {found.rows.map((hit) => {
        const o = options.find((x) => x.key === `${hit.kind}:${hit.id}`)!
        return (
          <Row
            key={o.key}
            {...props(o)}
            name={hit.name}
            short={hit.kind === 'metric' ? hit.short : undefined}
            detail={hit.detail}
            missing={hit.kind === 'metric' ? hit.missing : null}
          />
        )
      })}
      {found.more > 0 && (
        <p aria-hidden="true" className="m-0 px-3.5 pt-0.5 text-[11.5px] text-fg-3">
          {found.more.toLocaleString('en-US')} more. Type more of the name.
        </p>
      )}
    </Group>
  )
}

type BoardAnswer = Extract<ReturnType<typeof answerFor>, { kind: 'board' }>
type MissingAnswerT = Extract<ReturnType<typeof answerFor>, { kind: 'missing' }>

function AnswerHead({ answer }: { answer: ReturnType<typeof answerFor> }): React.JSX.Element {
  const metric = answer.metric
  return (
    <div className="flex items-baseline gap-2 px-3.5 pt-2.5 pb-1">
      <span className="text-[10.5px] font-medium tracking-[0.04em] text-fg-3 uppercase">
        Answer
      </span>
      <span className="text-[13px] font-semibold">{metric?.label ?? answer.question.ask}</span>
      {metric && metric.short !== metric.label && (
        <span className="text-[11px] text-fg-3">{metric.short}</span>
      )}
    </div>
  )
}

/** A question the league or the season cannot answer: its reason, outside the list. */
function MissingAnswer({ answer }: { answer: MissingAnswerT }): React.JSX.Element {
  return (
    <section aria-label="Answer" data-answer="missing" className="border-b border-line-2 pb-2.5">
      <AnswerHead answer={answer} />
      <p className="m-0 px-3.5 text-[12.5px] text-fg-2">{answer.reason}</p>
    </section>
  )
}

function AnswerBlock({
  answer,
  result,
  error,
  seasonWords,
  typeWords,
  optionProps
}: {
  answer: BoardAnswer
  result: StatsResult | null
  error: string | null
  seasonWords: string
  typeWords: string
  optionProps: React.HTMLAttributes<HTMLElement>
}): React.JSX.Element {
  const rows = result ? answerRows(result, answer.board, answer.metric, answer.query) : null
  // The option's name, what a screen reader hears on it: the statistic and who leads it.
  const label = [
    `Answer: ${answer.metric.label}.`,
    error
      ? error
      : rows === null
        ? 'Reading.'
        : rows.length === 0
          ? NO_ROWS
          : `${rows[0].name} leads with ${rows[0].value}.`,
    'Enter opens the leaderboard.'
  ].join(' ')
  return (
    <section
      data-answer="board"
      {...optionProps}
      aria-label={label}
      className="mx-1.5 mt-1 cursor-pointer rounded-[8px] pb-1 data-[active]:bg-sel"
    >
      <AnswerHead answer={answer} />
      {error ? (
        <p className="m-0 px-3.5 py-1 text-[12.5px] text-bad">{error}</p>
      ) : rows === null ? (
        // The rows' room is held while the board is read, so the list under does not jump.
        <div aria-busy="true" style={{ height: ANSWER_ROWS * 22 }} />
      ) : rows.length === 0 ? (
        <p className="m-0 px-3.5 py-1 text-[12.5px] text-fg-2">{NO_ROWS}</p>
      ) : (
        <ol className="m-0 list-none p-0" data-answer-rows="">
          {rows.map((r) => (
            <li
              key={r.id}
              className="grid h-[22px] grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-2 px-3.5 text-[12.5px]"
            >
              <span className="font-mono text-fg-3 tabular-nums">{r.rank ?? ''}</span>
              <span className="truncate">
                {r.name}
                {r.team && <span className="ml-1.5 text-[11px] text-fg-3">{r.team}</span>}
              </span>
              <span className="font-mono font-semibold tabular-nums">{r.value}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="flex items-center px-3.5 pt-1 pb-1.5 text-[11.5px] text-fg-2">
        <span>{answerNote(answer.board, seasonWords, typeWords)}</span>
        <span className="ml-auto font-semibold text-fg">Open the leaderboard ↵</span>
      </div>
    </section>
  )
}

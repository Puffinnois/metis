import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Popover } from 'radix-ui'
import { BookOpen, ChartLine, ChartScatter, ListOrdered } from 'lucide-react'
import {
  DoorProvider,
  doorOfKey,
  doorsFor,
  useDoors,
  type Door,
  type DoorActions,
  type DoorKey,
  type DoorSubject
} from '@/lib/stats/doorway'
import { cn } from '@/lib/utils'
import type { BoardMode, MetricInfo } from '@shared/stats/types'
import { noteNav } from '@/lib/navCause'

/*
 * Every statistic is a doorway (T1910, card 5). A statistic's name is a button: a click, or Enter or
 * Space on it, opens its card, which names the statistic plainly with its abbreviation and formula and
 * offers the ways onward, each with its key: L the board sorted by it, C a chart of it against
 * another, T this player's or team's trend of it, G its Glossary entry. A name is not a statistic, so
 * Space and C keep their meaning on names (the peek, the tray). Escape closes the card and gives the
 * focus back to the name. The card opens nothing by itself: what a door opens is a page.
 */

const ICONS: Record<DoorKey, typeof ListOrdered> = {
  L: ListOrdered,
  C: ChartScatter,
  T: ChartLine,
  G: BookOpen
}

/**
 * A statistic's name as a doorway: `children` is the name as the screen draws it, wrapped in the
 * button that opens the card. Without the shell's doors (a screen rendered alone) it is the name.
 *
 * The rest of the props and the ref go on the button: the name sits inside the analyst's hover card
 * (`MetricHover`), whose trigger hands its pointer and focus handlers to its child, and the root of
 * this component is a popover with no element of its own to take them.
 */
export function MetricDoor({
  info,
  subject,
  className,
  children,
  closeKey,
  boundary,
  ...rest
}: {
  info: MetricInfo
  /** Whose page it is on: their trend is a door. */
  subject: DoorSubject | null
  className?: string
  children: React.ReactNode
  /** A change of it closes the card: a board's sort, so the card never names a column moved away. */
  closeKey?: string
  /** The frame the card keeps within: a board's scroller. Absent: the window. */
  boundary?: Element | null
} & Omit<React.ComponentPropsWithRef<'button'>, 'children'>): React.JSX.Element {
  const actions = useDoors()
  const [open, setOpen] = useState(false)
  const uid = useId()
  // A new sort closes the card (React's way to adjust state to a prop: during render, not an effect).
  const [closedAt, setClosedAt] = useState(closeKey)
  if (closedAt !== closeKey) {
    setClosedAt(closeKey)
    if (open) setOpen(false)
  }
  // A scroll of anything that holds the name moves it from under the card: the card closes. A scroll
  // inside the card, or elsewhere, leaves it.
  useEffect(() => {
    if (!open) return
    const onScroll = (e: Event): void => {
      const t = e.target
      const el = document.querySelector(`[data-door-trigger="${CSS.escape(uid)}"]`)
      if (el && (t === document || (t instanceof Node && t.contains(el)))) setOpen(false)
    }
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => document.removeEventListener('scroll', onScroll, { capture: true })
  }, [open, uid])
  if (!actions) return <>{children}</>
  // A statistic with no door to offer (one the league lacks, with no Glossary entry) is no doorway:
  // the name as drawn, still the hover card's trigger by pointer.
  if (doorsFor(info, subject, actions.boardWords).length === 0) {
    // The trigger's handlers and data, not the button's ref or its place in the Tab order.
    const plain: Record<string, unknown> = { ...rest }
    delete plain.ref
    delete plain.tabIndex
    return (
      <span {...(plain as React.HTMLAttributes<HTMLSpanElement>)} className={className}>
        {children}
      </span>
    )
  }
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          {...rest}
          data-door-trigger={uid}
          type="button"
          data-metric-door={info.id}
          aria-haspopup="dialog"
          title={undefined}
          className={cn(
            // The name keeps the look of the text it stands in: a button resets the case (Tailwind's
            // base), and a league style's display face sets its own (D58).
            'cursor-pointer text-left [text-transform:inherit] underline decoration-line underline-offset-[3px] outline-none hover:decoration-current focus-visible:rounded-[3px] focus-visible:shadow-[0_0_0_2px_var(--cobalt)]',
            className
          )}
        >
          {children}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <DoorCard
          info={info}
          subject={subject}
          actions={actions}
          boundary={boundary}
          onClose={() => setOpen(false)}
        />
      </Popover.Portal>
    </Popover.Root>
  )
}

/**
 * The mode on show over `children` (the home's Totals switch, a page's own): the board a statistic's
 * L door opens there reads in it (T1910). Outside one, per game.
 */
export function DoorMode({
  mode,
  children
}: {
  mode: BoardMode
  children: React.ReactNode
}): React.JSX.Element {
  const outer = useDoors()
  const value = useMemo(() => outer && { ...outer, boardMode: mode }, [outer, mode])
  return <DoorProvider value={value}>{children}</DoorProvider>
}

/** The card: the statistic in plain words, then its doors. */
function DoorCard({
  info,
  subject,
  actions,
  boundary,
  onClose
}: {
  info: MetricInfo
  subject: DoorSubject | null
  actions: DoorActions
  boundary?: Element | null
  onClose: () => void
}): React.JSX.Element {
  const doors = doorsFor(info, subject, actions.boardWords)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const go = (door: Door): void => {
    noteNav(`door ${door.key} ${info.id}`)
    onClose()
    if (door.key === 'L') actions.onBoard(info.id, actions.boardMode)
    else if (door.key === 'C') actions.onChart(info.id)
    else if (door.key === 'T' && subject) actions.onTrend(subject, info.id)
    else actions.onGlossary(info.id)
  }
  // A plain key pressed in the card is the card's, wherever it hangs and wherever in the card the
  // focus is: on a door, or on the card itself after a click on its words. React passes a portal's
  // events up its component tree, so without this the rail's arrows and J and K would change the
  // player under an open card. Escape still closes the card and gives the focus back to the name:
  // Radix hears it on the document first. A key with Ctrl, Cmd or Alt held is not the card's and goes
  // on: the dev keys act, and Back, Undo and the box leave it alone over a card by their own rules.
  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    e.stopPropagation()
    const door = doorOfKey(doors, e.key)
    if (door) {
      e.preventDefault()
      go(door)
      return
    }
    // The arrows walk the doors. Tab and Shift+Tab go round them, as in the dialog the card's name
    // announces, never out of it: between doors the browser's own Tab, and past the last or before
    // the first Radix's focus loop on this same element, which runs after this handler whatever it
    // did (handling Tab here too moved the focus twice). Only from the card itself (after a click on
    // its words), where the loop does not act, does Tab go to a door here.
    const at = buttons.current.findIndex((b) => b === document.activeElement)
    const by =
      e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey && at < 0)
        ? 1
        : e.key === 'ArrowUp' || (e.key === 'Tab' && at < 0)
          ? -1
          : 0
    if (by !== 0 && doors.length > 0) {
      e.preventDefault()
      const next =
        at < 0 ? (by > 0 ? 0 : doors.length - 1) : (at + by + doors.length) % doors.length
      buttons.current[next]?.focus()
      return
    }
    // Space on a door presses it (a button's own); on the card's words it does nothing, not even
    // scroll the page under the card.
    if (e.key === ' ' && e.target === e.currentTarget) e.preventDefault()
  }
  return (
    <Popover.Content
      side="bottom"
      align="start"
      sideOffset={6}
      collisionPadding={12}
      collisionBoundary={boundary ?? undefined}
      data-door-content
      aria-label={`${info.label}: ways onward`}
      onKeyDown={onKeyDown}
      onKeyUp={(e) => {
        if (!(e.ctrlKey || e.metaKey || e.altKey)) e.stopPropagation()
      }}
      className="z-50 w-[300px] overflow-hidden rounded-[10px] bg-panel text-fg shadow-[0_0_0_1px_var(--line),0_10px_28px_rgba(0,0,0,0.18)] outline-none"
    >
      <div data-door-card={info.id}>
        <div className="flex flex-col gap-1 px-3 pt-2.5 pb-2.5">
          <div className="flex items-baseline gap-2">
            <span className="text-[13px] font-semibold">{info.label}</span>
            {info.short !== info.label && (
              <span className="text-[11px] text-fg-3">{info.short}</span>
            )}
          </div>
          <p className="m-0 text-[12px] leading-snug text-fg-2">{info.description}</p>
          {info.unavailable && <p className="m-0 text-[12px] text-fg-3">{info.unavailable}</p>}
        </div>
        <ul className="m-0 list-none p-0" aria-label="Ways onward">
          {doors.map((d, i) => {
            const Icon = ICONS[d.key]
            return (
              <li key={d.key}>
                <button
                  ref={(el) => {
                    buttons.current[i] = el
                  }}
                  type="button"
                  // The first door takes the focus as the card opens, so its keys work at once.
                  // eslint-disable-next-line jsx-a11y/no-autofocus -- The user just opened this card, so its first door takes the focus.
                  autoFocus={i === 0}
                  aria-keyshortcuts={d.key}
                  data-door={d.key}
                  onClick={() => go(d)}
                  className="flex h-[30px] w-full cursor-pointer items-center gap-2 border-t border-line-2 px-3 text-left text-[12px] outline-none hover:bg-hover focus-visible:bg-sel"
                >
                  <Icon aria-hidden="true" className="size-[13px] shrink-0 text-fg-2" />
                  <span className="min-w-0 flex-1 truncate">{d.label}</span>
                  <kbd className="shrink-0 rounded-[4px] px-1 font-sans text-[10.5px] text-fg-3 shadow-[0_0_0_1px_var(--line)]">
                    {d.key}
                  </kbd>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </Popover.Content>
  )
}

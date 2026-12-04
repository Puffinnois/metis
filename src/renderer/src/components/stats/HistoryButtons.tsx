import { startTransition, useId, useRef, useState } from 'react'
import { DropdownMenu } from 'radix-ui'
import { focusHistoryButton } from '@/lib/historyFocus'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { LeagueId } from '@shared/leagues'

/** A page in Back's list: its league, what it shows and its season. */
export interface BackItem {
  index: number
  league: LeagueId
  /** The league as the screens write it ("NBA", "NCAA Men"). */
  leagueName: string
  title: string
  season: string
}

export interface HistoryControls {
  canGoBack: boolean
  canGoForward: boolean
  onBack: () => void
  onForward: () => void
  /** The pages before this one, the latest first (at most ten). */
  list: BackItem[]
  /** Opens a page of the list as it was left. */
  onGo: (index: number) => void
  /** What the page before and the page after show, for the buttons' tooltips. */
  backTo?: string | null
  forwardTo?: string | null
}

/** How long a press on Back is held before it opens the list instead. */
export const LONG_PRESS_MS = 500

const buttonClass =
  'flex size-7 cursor-pointer items-center justify-center rounded-[6px] text-fg-2 hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-[var(--cobalt)] disabled:cursor-default disabled:opacity-25 disabled:hover:bg-transparent'

/**
 * ← and → at the start of the nav (D59, T1914): the page before and the page after, each greyed out
 * when there is none. Alt+← and Alt+→ and the mouse's back and forward buttons do the same. A right
 * click or a long press on ←, or the menu key or Shift+F10 on it, lists the last pages, each named by
 * what it shows.
 */
export function HistoryButtons({
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  list,
  onGo,
  backTo = null,
  forwardTo = null
}: HistoryControls): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const labelId = useId()
  const back = useRef<HTMLButtonElement>(null)
  const forward = useRef<HTMLButtonElement>(null)
  const press = useRef<ReturnType<typeof setTimeout> | null>(null)
  // A long press opened the list: the click that ends it does not also go back.
  const held = useRef(false)
  const showList = (): void => {
    if (list.length > 0) setOpen(true)
  }
  const endPress = (): void => {
    if (press.current) clearTimeout(press.current)
    press.current = null
  }

  return (
    <div className="relative -ml-1.5 flex items-center">
      <DropdownMenu.Root open={open} onOpenChange={setOpen} modal={false}>
        {/* The list hangs from Back, which stays an ordinary button: the trigger is only an anchor. */}
        <DropdownMenu.Trigger asChild>
          <span aria-hidden="true" tabIndex={-1} className="pointer-events-none absolute size-7" />
        </DropdownMenu.Trigger>
        <button
          ref={back}
          type="button"
          aria-label="Back"
          aria-haspopup="menu"
          aria-expanded={open}
          title={
            backTo
              ? `Back to ${backTo} (Alt+Left). Right-click or hold for the last pages.`
              : 'Back (Alt+Left)'
          }
          disabled={!canGoBack}
          onClick={(e) => {
            if (held.current) {
              held.current = false
              return
            }
            const keyboard = document.activeElement === back.current
            // A pointer's click (a detail of 1 or more; a mouse press focuses the button too) paints
            // the press first and the page it opens in the next frames (T1909); a key's opens it at
            // once.
            if (e.detail === 0) onBack()
            else startTransition(onBack)
            if (keyboard) focusHistoryButton()
          }}
          onContextMenu={(e) => {
            e.preventDefault()
            showList()
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            held.current = false
            endPress()
            press.current = setTimeout(() => {
              held.current = true
              showList()
            }, LONG_PRESS_MS)
          }}
          onPointerUp={endPress}
          onPointerLeave={endPress}
          onKeyDown={(e) => {
            if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
              e.preventDefault()
              showList()
            }
          }}
          className={buttonClass}
        >
          <ArrowLeft className="size-4" />
        </button>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="start"
            sideOffset={8}
            collisionPadding={12}
            onCloseAutoFocus={(e) => {
              // Back to Back, not to the anchor; to Forward once the first page is on screen and Back
              // is greyed out, so the keyboard keeps its place in the nav. Looked at a frame later,
              // when the page chosen has been opened.
              e.preventDefault()
              back.current?.focus()
              focusHistoryButton()
            }}
            // Named by its own heading: the trigger it hangs from is a bare anchor with no name.
            aria-labelledby={labelId}
            className="z-50 flex w-[340px] max-w-[calc(100vw-24px)] flex-col rounded-[var(--lg-radius)] bg-panel py-1 text-[12.5px] text-fg shadow-[0_0_0_1px_var(--line),0_10px_28px_var(--shadow-c)]"
          >
            <DropdownMenu.Label
              id={labelId}
              className="px-3 pt-1.5 pb-1 text-[11px] font-medium text-fg-3"
            >
              Back to
            </DropdownMenu.Label>
            {list.map((item) => (
              <DropdownMenu.Item
                key={item.index}
                onSelect={() => onGo(item.index)}
                className="flex h-[30px] cursor-pointer items-center gap-2 px-3 outline-none data-[highlighted]:bg-hover"
              >
                <span className="inline-flex h-[18px] min-w-[44px] shrink-0 items-center justify-center rounded-[4px] bg-panel-2 px-1 text-[10px] font-semibold text-fg-2">
                  {item.leagueName}
                </span>
                <span className="min-w-0 truncate">{item.title}</span>
                {/* A fixed column, so the seasons line up whatever the titles' length. */}
                <span className="ml-auto w-[52px] shrink-0 text-right text-[11px] text-fg-3 tabular-nums">
                  {item.season}
                </span>
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <button
        ref={forward}
        type="button"
        aria-label="Forward"
        title={forwardTo ? `Forward to ${forwardTo} (Alt+Right)` : 'Forward (Alt+Right)'}
        disabled={!canGoForward}
        onClick={(e) => {
          const keyboard = document.activeElement === forward.current
          if (e.detail === 0) onForward()
          else startTransition(onForward)
          if (keyboard) focusHistoryButton()
        }}
        className={buttonClass}
      >
        <ArrowRight className="size-4" />
      </button>
    </div>
  )
}

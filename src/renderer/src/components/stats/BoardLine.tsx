import { forwardRef, useState } from 'react'
import { Popover } from 'radix-ui'
import { Bookmark, ChevronDown, Plus, X } from 'lucide-react'
import { errorMessage } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * The parts of the full leaderboard's line (D59, T1915): each reads as words in a sentence and opens in
 * place. A part of one choice is the select it always was, dressed as a word, so a click and a pick,
 * or the arrows on it, still change it; a part of several controls opens a panel holding them.
 */

const TOKEN =
  'inline-flex h-[26px] max-w-full min-w-0 cursor-pointer items-center gap-[5px] rounded-[7px] bg-panel px-[9px] text-[13px] font-medium text-fg shadow-[0_0_0_1px_var(--line)] outline-none hover:bg-hover focus-visible:shadow-[0_0_0_2px_var(--cobalt)] data-[state=open]:shadow-[0_0_0_1.5px_var(--cobalt)]'

/** The small words between the parts: "in", "·", "where". */
export function Joiner({ children }: { children: string }): React.JSX.Element {
  return <span className="text-[13px] text-fg-3">{children}</span>
}

const Chevron = (): React.JSX.Element => (
  <ChevronDown aria-hidden="true" className="size-2.5 shrink-0 text-fg-3" strokeWidth={2.6} />
)

/** A part that opens a panel of its controls; Escape or a click away closes it, focus back on it. */
export function Part({
  id,
  label,
  words,
  children,
  width = 360
}: {
  id: string
  /** What the part is, for its name: "Who", "What", "When", "How counted". */
  label: string
  words: string
  children: React.ReactNode
  width?: number
}): React.JSX.Element {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          data-part={id}
          aria-label={`${label}: ${words}`}
          title={`${label}: ${words}`}
          className={TOKEN}
        >
          <span className="truncate">{words}</span>
          <Chevron />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-label={label}
          data-part-panel={id}
          // Part of the board: Ctrl+Z inside it undoes the board (D59).
          data-board-panel=""
          // The keyboard starts on the choice shown (the category, the position), so the next is a
          // Tab or two away, not the whole list.
          onOpenAutoFocus={(e) => {
            const chosen = (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(
              '[aria-selected="true"], [aria-checked="true"]'
            )
            if (chosen) {
              e.preventDefault()
              chosen.focus()
            }
          }}
          style={{ width }}
          className="z-50 flex max-w-[calc(100vw-24px)] flex-col gap-3 rounded-[10px] bg-panel p-3 text-[12.5px] shadow-[0_0_0_1px_var(--line),0_10px_28px_var(--shadow-c)]"
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** A heading over a group of controls in a part's panel. */
export function PartGroup({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="text-[11px] font-medium text-fg-3">{label}</div>
      {children}
    </div>
  )
}

/**
 * A part of one choice: a native select, sized to its words. The arrows change it where it sits, as
 * the select it replaces did; a click opens its list in place.
 */
export function SelectPart<V extends string | number>({
  id,
  title,
  value,
  options,
  onChange
}: {
  id: string
  title: string
  value: V
  options: { value: V; label: string }[]
  onChange: (value: V) => void
}): React.JSX.Element {
  return (
    <span className="relative inline-flex">
      <select
        data-part={id}
        title={title}
        aria-label={title}
        value={String(value)}
        onChange={(e) => {
          const picked = options.find((o) => String(o.value) === e.target.value)
          if (picked) onChange(picked.value)
        }}
        className={cn(TOKEN, 'appearance-none pr-[22px] [field-sizing:content]')}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute top-1/2 right-[9px] -translate-y-1/2">
        <Chevron />
      </span>
    </span>
  )
}

/** A condition in the line: its words open the Filters panel, its cross removes it. */
export function ConditionPart({
  id,
  text,
  off,
  title,
  onOpen,
  onRemove
}: {
  /** The condition's id (`conditionId`), as its chip always carried. */
  id: string
  text: string
  /** Unfinished, or on an attribute the league lacks: dashed, as the chips always were. */
  off: boolean
  title: string
  /** Handed the words' button, for focus to go back to when the panel closes. */
  onOpen: (from: HTMLElement) => void
  onRemove: () => void
}): React.JSX.Element {
  return (
    <span
      data-chip={id}
      title={title}
      className={cn(
        'inline-flex h-[26px] max-w-full min-w-0 items-center gap-1 rounded-[7px] pr-1 pl-[9px] text-[13px] font-medium',
        off
          ? 'text-fg-3 shadow-[inset_0_0_0_1px_var(--line)] [border:1px_dashed_var(--line)]'
          : 'bg-cobalt-soft text-fg shadow-[0_0_0_1px_var(--line)]'
      )}
    >
      <button
        type="button"
        onClick={(e) => onOpen(e.currentTarget)}
        aria-label={`Edit ${text}`}
        className="min-w-0 cursor-pointer truncate rounded-[3px] outline-none focus-visible:outline-2 focus-visible:outline-[var(--cobalt)]"
      >
        {text}
      </button>
      <button
        type="button"
        aria-label={`Remove ${text}`}
        onClick={onRemove}
        className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-[4px] text-fg-2 outline-none hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-[var(--cobalt)]"
      >
        <X className="size-[11px]" strokeWidth={2.6} />
      </button>
    </span>
  )
}

/** "+ Condition": opens the Filters panel, its search first. */
export const AddCondition = forwardRef<
  HTMLButtonElement,
  React.ComponentProps<'button'> & { count: number }
>(function AddCondition({ count, className, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      title="Filter the rows by who they are or what they did"
      aria-label={count > 0 ? `Filters, ${count} set: add a condition` : 'Add a condition'}
      data-part="filters"
      className={cn(
        'inline-flex h-[26px] shrink-0 cursor-pointer items-center gap-1 rounded-[7px] px-[9px] text-[12px] text-fg-2 outline-none [border:1px_dashed_var(--line)] hover:text-fg focus-visible:shadow-[0_0_0_2px_var(--cobalt)] data-[state=open]:text-fg',
        className
      )}
      {...rest}
    >
      <Plus aria-hidden="true" className="size-3" strokeWidth={2.4} />
      Condition
    </button>
  )
})

/**
 * The view on screen (D59): its name, and once the board differs from it, "Edited" with Save (over it),
 * Save as new and Revert. A board opened from no view shows nothing here.
 */
export function ViewState({
  name,
  edited,
  onSave,
  onSaveAsNew,
  onRevert
}: {
  name: string
  edited: boolean
  onSave: () => Promise<void>
  /** Rejects with a readable message (a name taken is replaced, as the Views menu always did). */
  onSaveAsNew: (name: string) => Promise<void>
  onRevert: () => void
}): React.JSX.Element {
  const [asNew, setAsNew] = useState(false)
  const [newName, setNewName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const act = async (f: () => Promise<void>): Promise<boolean> => {
    setBusy(true)
    setError(null)
    try {
      await f()
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    } finally {
      setBusy(false)
    }
  }
  const button =
    'h-[26px] cursor-pointer rounded-[6px] px-2.5 text-[11.5px] font-semibold whitespace-nowrap disabled:cursor-default disabled:opacity-50 outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--cobalt)]'
  return (
    <div className="flex min-w-0 items-center gap-2" data-view-state={edited ? 'edited' : 'saved'}>
      <Bookmark aria-hidden="true" className="size-3.5 shrink-0 text-fg-2" />
      <span
        className="max-w-[200px] min-w-0 truncate text-[13px] font-semibold"
        title={`The view “${name}”`}
      >
        {name}
      </span>
      {edited && (
        <>
          <span className="inline-flex h-5 shrink-0 items-center rounded-[10px] bg-cobalt-soft px-2 text-[11px] font-semibold text-fg">
            Edited
          </span>
          <button
            type="button"
            disabled={busy}
            title={`Save these changes over “${name}”`}
            onClick={() => void act(onSave)}
            className={cn(button, 'bg-[var(--ink)] text-[var(--paper)]')}
          >
            Save
          </button>
          <Popover.Root
            open={asNew}
            onOpenChange={(o) => {
              setAsNew(o)
              setError(null)
              if (o) setNewName('')
            }}
          >
            <Popover.Trigger asChild>
              <button
                type="button"
                disabled={busy}
                className={cn(button, 'font-medium text-fg shadow-[0_0_0_1px_var(--line)]')}
              >
                Save as new
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                align="end"
                sideOffset={6}
                collisionPadding={12}
                aria-label="Save as a new view"
                data-board-panel=""
                className="z-50 flex w-[280px] flex-col gap-1.5 rounded-[10px] bg-panel p-2.5 text-[12.5px] shadow-[0_0_0_1px_var(--line),0_10px_28px_var(--shadow-c)]"
              >
                <form
                  className="flex gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void act(() => onSaveAsNew(newName)).then((ok) => ok && setAsNew(false))
                  }}
                >
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Name the new view"
                    aria-label="New view name"
                    maxLength={60}
                    className="h-7 min-w-0 flex-1 rounded-[6px] border border-line bg-panel px-2 text-fg outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busy || !newName.trim()}
                    className="h-7 shrink-0 cursor-pointer rounded-[6px] bg-cobalt px-2.5 font-semibold text-on-cobalt disabled:cursor-default disabled:opacity-50"
                  >
                    Save
                  </button>
                </form>
                {error && <div className="text-bad">{error}</div>}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          <button
            type="button"
            disabled={busy}
            title={`Back to “${name}” as saved`}
            onClick={onRevert}
            className={cn(button, 'font-medium text-fg shadow-[0_0_0_1px_var(--line)]')}
          >
            Revert
          </button>
        </>
      )}
      {error && !asNew && <span className="truncate text-[12px] text-bad">{error}</span>}
    </div>
  )
}

import { ArrowLeft } from 'lucide-react'

/** Where the page on screen was reached from, and the way back to it. */
export interface TrailFrom {
  /** "Points leaders, 2025-26". */
  words: string
  onGo: () => void
}

/**
 * The trail (D59, T1914): one quiet line over a page opened from another, a link back to that page
 * ("← Points leaders, 2025-26"). A screen opened from the nav has none. Its 28 px are the only height
 * it adds to a page.
 */
export function Trail({ from }: { from: TrailFrom }): React.JSX.Element {
  return (
    <div data-trail="" className="flex h-7 shrink-0 items-center px-4 text-[12px] leading-none">
      <button
        type="button"
        onClick={from.onGo}
        aria-label={`Back to ${from.words}`}
        title={`Back to ${from.words}`}
        className="flex h-6 min-w-0 cursor-pointer items-center gap-1 rounded-[4px] px-1 text-fg-2 underline-offset-2 hover:text-fg hover:underline focus-visible:text-fg focus-visible:underline focus-visible:outline-2 focus-visible:outline-[var(--cobalt)]"
      >
        <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{from.words}</span>
      </button>
    </div>
  )
}

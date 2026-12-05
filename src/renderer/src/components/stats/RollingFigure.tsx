import { useState } from 'react'
import { lastInput, useVisit } from '@/lib/motion'
import { nextRoll, sameRoll, type RollState } from '@/lib/rolling'

/**
 * A page's headline number rolling into place (D58, T1908): when the page is opened by the pointer
 * (or at launch), or its scope is changed by the pointer, the new figure's characters rise into place
 * 30 ms apart over --motion-moderate (`lib/rolling.ts` says when). Only the final figure is drawn,
 * never a count through wrong values; each character keeps its own width (tabular figures, transform
 * only), so nothing shifts; a screen reader reads the figure once. Reduced fades it in; Off draws it
 * at once (main.css).
 *
 * Only for a page's headline numbers (the hero's record, the summary tiles), never a table cell.
 */
export function RollingFigure({
  value,
  scope
}: {
  value: string
  /** The scope the figure is read in: a change of it rolls the new figure. */
  scope: string
}): React.JSX.Element {
  const visit = useVisit()
  const [state, setState] = useState<RollState | null>(null)
  const next = nextRoll(state, {
    visit: visit.id,
    live: visit.live,
    scope,
    value,
    byKey: lastInput() === 'key'
  })
  // Kept in render: React draws again at once with it, and the roll's key holds still after that.
  if (!sameRoll(state, next)) setState(next)
  if (next.rolled !== value) return <>{value}</>
  return (
    <>
      <span className="sr-only">{value}</span>
      <span key={next.roll} aria-hidden="true" data-rolling="">
        {[...value].map((c, i) => (
          <span
            key={i}
            className="m-roll"
            style={{ '--m-delay': `${i * 30}ms` } as React.CSSProperties}
          >
            {c}
          </span>
        ))}
      </span>
    </>
  )
}

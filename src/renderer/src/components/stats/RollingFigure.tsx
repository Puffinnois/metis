import { useEffect, useState } from 'react'
import { motionLevel, useReveal } from '@/lib/motion'
import { rollMs } from '@/lib/rolling'

/**
 * A page's headline number rolling into place (D58, T1908): the figure's characters rise into place
 * 30 ms apart over --motion-moderate. It goes through the same decision as the page's other surfaces
 * (`useReveal('figures')`, the manager's ruling of 2026-12-05): decided once in the visit, at the first
 * figure drawn with a digit, and only on a page opened by the pointer (or at launch), at a level not
 * Off, with no key pressed since. Only the figure drawn at that claim rolls, once: a figure changed
 * later in the visit (a new scope) is drawn at once. Only the final figure is drawn, never a count
 * through wrong values; each character keeps its own width (tabular figures, transform only), so
 * nothing shifts; a screen reader reads the figure once. Reduced fades it in; Off draws it at once
 * (main.css).
 *
 * Only for a page's headline numbers (the hero's record, the summary tiles), never a table cell.
 */
export function RollingFigure({ value }: { value: string }): React.JSX.Element {
  const { place, since, key } = useReveal('figures', /\d/.test(value))
  // The figure the claim was made for, in this visit: the only one that rolls.
  const [claimed, setClaimed] = useState<{ key: number; value: string } | null>(null)
  if (place !== null && claimed?.key !== key) setClaimed({ key, value })
  // Once the roll has ended the figure is plain text again, so it is selected, copied and found once.
  const [ended, setEnded] = useState(0)
  const left = rollMs(value) - since
  const rolling =
    place !== null &&
    claimed?.key === key &&
    claimed.value === value &&
    ended !== key &&
    left > 0 &&
    motionLevel() !== 'off'
  useEffect(() => {
    if (!rolling) return
    const t = setTimeout(() => setEnded(key), left)
    return () => clearTimeout(t)
    // `left` is read once, when the roll starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolling, key])
  if (!rolling) return <>{value}</>
  return (
    <>
      <span className="sr-only">{value}</span>
      {/* Not selectable, so a copy made mid-roll gives the figure once, from the line above. */}
      <span key={key} aria-hidden="true" data-rolling="" className="select-none">
        {[...value].map((c, i) => (
          <span
            key={i}
            className="m-roll"
            style={{ '--m-delay': `${i * 30 - since}ms` } as React.CSSProperties}
          >
            {c}
          </span>
        ))}
      </span>
    </>
  )
}

import { useEffect, useState } from 'react'
import { motionLevel, useReveal } from '@/lib/motion'
import { rollEnds, rollLeft, rollMs } from '@/lib/rolling'

/**
 * A page's headline number rolling into place (D58, T1908): the figure's characters rise into place
 * 30 ms apart over --motion-moderate. It goes through the same decision as the page's other surfaces
 * (`useReveal('figures')`, the manager's ruling of 2026-12-05): decided once in the visit, at the first
 * real figure drawn with a digit (a stand-in drawn while the page loads is not one, and takes no part),
 * and only on a page opened by the pointer (or at launch), at a level not Off, with no key pressed
 * since. Only the figure drawn at that claim rolls, once, for as long as the roll lasts from the claim:
 * a figure changed later in the visit (a new scope) is drawn at once, and a roll interrupted is not
 * played again. Only the final figure is drawn, never a count through wrong values; each character
 * keeps its own width (tabular figures, transform only), so nothing shifts; a screen reader reads the
 * figure once. Reduced fades it in; Off draws it at once (main.css).
 *
 * Only for a page's headline numbers (the hero's record, the summary tiles), never a table cell.
 */
export function RollingFigure({ value }: { value: string }): React.JSX.Element {
  const { place, since, key } = useReveal('figures', /\d/.test(value))
  // The figure the claim was made for in this visit, and when its roll ends (`performance.now()`).
  const [claimed, setClaimed] = useState<{ key: number; value: string; ends: number } | null>(null)
  if (place !== null && claimed?.key !== key)
    setClaimed({ key, value, ends: rollEnds(value, since) })
  // Drawn again when the roll ends, so the figure is plain text again: selected, copied and found once.
  const [, setTick] = useState(0)
  const left = claimed ? rollLeft(claimed.ends) : 0
  const rolling =
    place !== null &&
    claimed?.key === key &&
    claimed.value === value &&
    left > 0 &&
    motionLevel() !== 'off'
  useEffect(() => {
    if (!rolling) return
    // Rounded up, and a millisecond more: a timer cut to whole milliseconds could fire a fraction
    // early, find time left and set no other, leaving the figure split.
    const t = setTimeout(() => setTick((n) => n + 1), Math.ceil(left) + 1)
    return () => clearTimeout(t)
    // `left` is read when the roll starts; whether it rolls follows from the claim's time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolling, key])
  if (!rolling || !claimed) return <>{value}</>
  return (
    <>
      <span className="sr-only">{value}</span>
      {/* Not selectable, so a copy made mid-roll gives the figure once, from the line above. */}
      <RollChars key={key} value={value} ends={claimed.ends} />
    </>
  )
}

/** The characters of a roll, each delayed by where the roll has got to when they are drawn. */
function RollChars({ value, ends }: { value: string; ends: number }): React.JSX.Element {
  // Read once, when drawn: a re-render keeps each delay, so a running animation is not moved.
  const [run] = useState(() => rollMs(value) - rollLeft(ends))
  return (
    <span aria-hidden="true" data-rolling="" className="select-none">
      {[...value].map((c, i) => (
        <span
          key={i}
          className="m-roll"
          style={{ '--m-delay': `${Math.round(i * 30 - run)}ms` } as React.CSSProperties}
        >
          {c}
        </span>
      ))}
    </span>
  )
}

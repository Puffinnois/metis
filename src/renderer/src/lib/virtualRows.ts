import { useEffect, useLayoutEffect, useState } from 'react'
import {
  defaultRangeExtractor,
  observeElementRect,
  useVirtualizer,
  type Range
} from '@tanstack/react-virtual'

/**
 * A long list drawn only where it is seen (T1909): the leaderboard's rows and the player rail's. The
 * rows in view are drawn, a few more on each side, and the rows in `keep` wherever they are: the
 * selected row, so it can be scrolled to, and the one holding the focus, so scrolling away never drops
 * the focus to the page. The rest are stood in for by spacers of their height, so the scroll bar, the
 * kept scroll (`data-keep-scroll`) and a jump to a row all work as if every row were there.
 *
 * Where the scroller has no height (the tests' document, which measures nothing, or a window too short
 * to give the list any room) every row is drawn: the list cannot tell which ones would be in view.
 */

/** A row to draw: its place in the list, and the room the rows not drawn take before it. */
export interface VirtualRow {
  index: number
  /** Pixels of spacer before the row: the rows skipped since the last one drawn. */
  gap: number
}

export interface VirtualRows {
  rows: VirtualRow[]
  /** Pixels of spacer after the last row drawn. */
  after: number
  /** For each drawn row's element (with `data-index`): its height is measured, not assumed. */
  measure: (el: Element | null) => void
  /** Spread on the rows' container: which row holds the focus, to keep it drawn. */
  focusProps: {
    onFocus: (e: React.FocusEvent<HTMLElement>) => void
    onBlur: (e: React.FocusEvent<HTMLElement>) => void
  }
}

const indexIn = (el: EventTarget | null): number | null => {
  const at = el instanceof Element ? el.closest('[data-index]') : null
  const n = at ? Number(at.getAttribute('data-index')) : NaN
  return Number.isInteger(n) ? n : null
}

export function useVirtualRows({
  count,
  scroller,
  list,
  size,
  keep = [],
  keys,
  overscan = 8,
  enabled = true
}: {
  count: number
  /** The element that scrolls. */
  scroller: React.RefObject<HTMLElement | null>
  /** The element the rows start in: how far it sits below the scroller's top is measured. */
  list: React.RefObject<HTMLElement | null>
  /** A row's height before it is measured. */
  size: number
  /** Rows drawn wherever they are, besides those in view. */
  keep?: readonly number[]
  /** Each row's id: the focused row is followed by it, so a re-sort that moves it keeps it drawn. */
  keys?: readonly string[]
  overscan?: number
  /** Off, every row is drawn. */
  enabled?: boolean
}): VirtualRows {
  // Null until the scroller is measured; then whether it has a height to draw into.
  const [laidOut, setLaidOut] = useState<boolean | null>(null)
  const [margin, setMargin] = useState(0)
  // The focused row, by its id where the rows have ids, else by its place; null once the focus has
  // really gone elsewhere.
  const [focused, setFocused] = useState<string | number | null>(null)
  // Whether the focus is still the list's: on one of its rows, or in a row's peek card (Tab from its
  // name; the card gives it back). The window losing the focus (another window, DevTools) leaves it
  // where it was: the name has it again on the way back, so its row stays drawn.
  const holdsFocus = (): boolean => {
    if (!document.hasFocus()) return true
    const at = document.activeElement
    if (!at || at === document.body) return false
    return (list.current?.contains(at) ?? false) || at.closest('[data-peek-card]') !== null
  }
  // Checked after every render while a row is kept for the focus: focus gone from a card to a spot
  // that takes none, or the focused row taken away by a search, sends the list no blur.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (focused !== null && !holdsFocus()) setFocused(null)
  })
  const focusedAt =
    focused === null ? -1 : typeof focused === 'number' ? focused : (keys?.indexOf(focused) ?? -1)
  // The virtualiser starts once the scroller is there. A list's first layout effects run before its
  // parent's ref to the scroller is set, and the virtualiser reads where the scroller is only once:
  // started early, it would read 0 and later scroll back there, over a scroll the page put back.
  const [attached, setAttached] = useState(false)
  // After every render until the scroller is there; once set, it never changes again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!attached && scroller.current) setAttached(true)
  })

  // The app is not built with React Compiler; the rows below are read from the virtualiser afresh on
  // every render, never kept.
  // eslint-disable-next-line react-hooks/incompatible-library
  const v = useVirtualizer<HTMLElement, Element>({
    count,
    enabled: enabled && attached,
    getScrollElement: () => scroller.current,
    estimateSize: () => size,
    overscan,
    scrollMargin: margin,
    // Where the scroller already is when the virtualiser takes it up: it scrolls there on taking it.
    initialOffset: () => scroller.current?.scrollTop ?? 0,
    // A first guess before the scroller is measured: a window's height, not every row.
    initialRect: { width: 0, height: typeof window === 'undefined' ? 0 : window.innerHeight },
    // Drawn in React's own time: a scroll is drawn in its next frame, without forcing a render
    // from inside another one.
    useFlushSync: false,
    observeElementRect: (instance, cb) =>
      observeElementRect(instance, (rect) => {
        setLaidOut(rect.height > 0)
        cb(rect)
      }),
    rangeExtractor: (range: Range) => {
      const base = defaultRangeExtractor(range)
      // The focused row and the rows either side of it, so Tab and Shift+Tab from it, in view or not,
      // land on the next row and the one before, as when every row was there. The selected row is
      // often among them: each row once.
      const around = focusedAt < 0 ? [] : [focusedAt - 1, focusedAt, focusedAt + 1]
      const extra = new Set(
        [...keep, ...around].filter((i) => i >= 0 && i < range.count && !base.includes(i))
      )
      return extra.size ? [...base, ...extra].sort((a, b) => a - b) : base
    }
  })

  // How far the rows sit below the scroller's top (a table's head, the notes above a list): measured
  // when the virtualiser starts and when the rows change, not on every render, since reading it
  // makes the browser lay the page out there and then.
  useLayoutEffect(() => {
    const sc = scroller.current
    const l = list.current
    if (!attached || !sc || !l) return
    const at = l.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop
    setMargin((was) => (Math.abs(at - was) > 0.5 ? at : was))
  }, [attached, count, scroller, list])

  const focusProps = {
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      const at = indexIn(e.target)
      setFocused(at === null ? null : keys ? (keys[at] ?? null) : at)
    },
    onBlur: (e: React.FocusEvent<HTMLElement>) => {
      const to = e.relatedTarget
      if (to instanceof Node && e.currentTarget.contains(to)) return
      // Where the focus went is known once the blur is over: a window switch gives no new target and
      // keeps the row, a press on a spot that takes no focus lets it go.
      setTimeout(() => {
        if (!holdsFocus()) setFocused(null)
      })
    }
  }

  if (!enabled || laidOut === false) {
    return {
      rows: Array.from({ length: count }, (_, index) => ({ index, gap: 0 })),
      after: 0,
      measure: () => {},
      focusProps
    }
  }
  if (!attached) {
    // Before the virtualiser starts: a window's worth from the top, the kept rows, and spacers sized
    // by the estimate, so the list is as tall as it will be.
    const first = Math.min(
      count,
      Math.ceil((typeof window === 'undefined' ? 0 : window.innerHeight) / size) + overscan
    )
    const at = [...new Set([...Array.from({ length: first }, (_, i) => i), ...keep])]
      .filter((i) => i >= 0 && i < count)
      .sort((a, b) => a - b)
    let next = 0
    const early = at.map((index) => {
      const row = { index, gap: (index - next) * size }
      next = index + 1
      return row
    })
    return { rows: early, after: (count - next) * size, measure: () => {}, focusProps }
  }
  const items = v.getVirtualItems()
  const rows: VirtualRow[] = []
  let end = margin
  for (const item of items) {
    rows.push({ index: item.index, gap: Math.max(0, item.start - end) })
    end = item.end
  }
  const total = v.getTotalSize() + margin
  return { rows, after: Math.max(0, total - end), measure: v.measureElement, focusProps }
}

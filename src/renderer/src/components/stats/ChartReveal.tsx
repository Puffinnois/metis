import { useReveal } from '@/lib/motion'

/**
 * A chart drawing once, left to right (D58, T1908): a cover of the chart's ground slides off it on its
 * page's first reveal. A changed axis, filter or scope on the same page draws at once. Put inside the
 * chart's positioned box, after the chart. Reduced fades the cover; Off draws none (main.css).
 *
 * Each of Explore's panels is its own surface (`trend`, `scatter`, Compare's `compare` bars), decided
 * when it is first drawn in the visit: Explore's tabs share one page, so a panel first opened by the
 * pointer moves even after another was opened by a key.
 */
export function ChartReveal({ surface }: { surface: string }): React.JSX.Element | null {
  const { place, since, key } = useReveal(surface)
  if (place === null) return null
  return (
    <span
      key={key}
      aria-hidden="true"
      data-chart-reveal=""
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <span className="m-reveal" style={{ '--m-delay': `${-since}ms` } as React.CSSProperties} />
    </span>
  )
}

import type { FigureMarks } from '@/lib/stats/useMarks'
import type { GameHigh } from '@/lib/stats/marks'
import { fmtDate } from '@/lib/stats/ratingHistory'
import { cn } from '@/lib/utils'

/**
 * The glyph of a career high, in the band and the game log alike: not the star, which is a favourite's,
 * and not the lead's triangle.
 */
export const CAREER_HIGH = '◆'

/**
 * A mark on a figure (D58, T1908): a fact the data establishes, written once, static. Its proof (the
 * earlier best it is above, or the second in the league) is in its hover, and in text a screen reader
 * reads once with the mark, since the chip takes no focus and a title alone is not read.
 */
export function MarkChip({
  kind,
  proof,
  spoken = proof,
  children
}: {
  kind: 'career-high' | 'leads'
  /** The hover's whole sentence. */
  proof: string
  /** What a screen reader hears after the chip's own words: the proof without repeating them. */
  spoken?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <span
      data-mark={kind}
      title={proof}
      className={cn(
        'page-tone-chip lg-display inline-flex w-fit items-center gap-1 rounded-[4px] px-1.5 py-[3px] text-[11px] leading-none whitespace-nowrap'
      )}
    >
      <span aria-hidden="true" className="text-fav">
        {kind === 'leads' ? '▲' : CAREER_HIGH}
      </span>
      {children}
      <span className="sr-only">. {spoken}</span>
    </span>
  )
}

/**
 * A headline figure's mark, on the row kept for it under the figure, so nothing moves when it
 * arrives: one at most, a league lead before a career high, the title giving both and their proof.
 */
export function FigureMark({
  marks,
  format,
  seasonName,
  about,
  more
}: {
  marks: FigureMarks | undefined
  /** The figure named, where the mark does not sit under it: "in win percentage". */
  about?: string
  /** More proof for the title: another figure the same mark stands for. */
  more?: string
  /** The figure written as the page writes it. */
  format: (v: number) => string
  seasonName: (season: number) => string
}): React.JSX.Element | null {
  if (!marks || (!marks.high && !marks.lead)) return null
  const { high, lead } = marks
  // The title names the figure this mark's proof is about: the first the chip names.
  const named = about ? ` ${about.split(' and ')[0]}` : ''
  const highWords =
    high &&
    `Career high: the best of ${high.of + 1} qualified seasons. Before: ${format(high.before)} in ${seasonName(high.beforeSeason)}.`
  const leadWords =
    lead &&
    (lead.second === null
      ? `${lead.words}${named}: the only qualified figure.`
      : `${lead.words}${named}. Second: ${format(lead.second)}.`)
  const title = [leadWords, highWords, more].filter(Boolean).join(' ')
  // Heard after the chip's words, so "Leads the NBA" is not said twice.
  const highProof =
    high &&
    `the best of ${high.of + 1} qualified seasons. Before: ${format(high.before)} in ${seasonName(high.beforeSeason)}.`
  const leadSpoken =
    lead &&
    (lead.second === null
      ? `The only qualified figure${named}.`
      : `Second${named}: ${format(lead.second)}.`)
  return lead ? (
    <MarkChip
      kind="leads"
      proof={title}
      spoken={[leadSpoken, highProof && `Also a career high: ${highProof}`, more]
        .filter(Boolean)
        .join(' ')}
    >
      {lead.words}
      {about && ` ${about}`}
    </MarkChip>
  ) : (
    <MarkChip
      kind="career-high"
      proof={title}
      spoken={highProof ? highProof[0].toUpperCase() + highProof.slice(1) : title}
    >
      Career high
    </MarkChip>
  )
}

/** The row kept under a headline figure for its mark: its height is there before the mark is. */
export function MarkRow({ children }: { children?: React.ReactNode }): React.JSX.Element {
  return <span className="flex h-[18px] items-center">{children}</span>
}

/** A game log cell's career high: the count, with a mark after it and its proof, with its date. */
export function GameHighCell({
  high,
  children
}: {
  high: GameHigh | undefined
  children: React.ReactNode
}): React.JSX.Element {
  if (!high) return <>{children}</>
  const proof = `Career high at the time: above every earlier game of the same season type (${high.of}). Before: ${high.before}, on ${fmtDate(high.beforeDate)}.`
  return (
    <span
      data-mark="career-high"
      title={proof}
      className="inline-flex items-center gap-1 font-semibold"
    >
      {children}
      <span aria-hidden="true" className="text-fav">
        {CAREER_HIGH}
      </span>
      <span className="sr-only">. {proof}</span>
    </span>
  )
}

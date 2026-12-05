import { cn } from '@/lib/utils'
import { useReveal } from '@/lib/motion'

/*
 * The league's band (D58), shared by the home (T1905) and the league-wide screens (T1907): the
 * league's colour in Vivid and Immersive, a panel ruled in the accent in Subtle, with its gloss, its
 * one sheen on arrival, the colleges' court paint and the NBA's ribbon under it. Everything it draws is
 * read from the `--lg-hero-*` tokens, so it never asks which league or theme is on screen.
 */

/** The band itself; its children are laid out in a row beside the colleges' court paint. */
export function LeagueBand({
  children,
  className
}: {
  children: React.ReactNode
  /** The band's padding, which differs between the home and the other screens. */
  className?: string
}): React.JSX.Element {
  const sweep = useReveal('hero')
  return (
    <>
      <header
        data-league-band=""
        className={cn('relative overflow-hidden', className ?? 'px-8 pt-[18px] pb-4')}
        style={{ color: 'var(--lg-hero-fg)', borderBottom: 'var(--lg-hero-rule)' }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-[-6px] bottom-0"
          style={{ background: 'var(--lg-hero-bg)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'var(--lg-hero-gloss)' }}
        />
        {/* The one sweep, as a page's hero has it: on a screen opened by the pointer (T1908). */}
        {sweep.place !== null && (
          <div
            key={sweep.key}
            aria-hidden="true"
            data-hero-sweep=""
            className="pointer-events-none absolute inset-y-0 left-0 w-[30%] bg-[linear-gradient(105deg,transparent_15%,rgb(255_255_255/0.24)_50%,transparent_85%)]"
            style={{
              display: 'var(--lg-hero-sheen)',
              opacity: 'var(--motion-travel)',
              animation:
                'lg-sheen var(--motion-chart) var(--motion-ease-out) var(--motion-base) 1 both'
            }}
          />
        )}
        <div className="relative flex gap-6">
          {children}
          <CourtPaint />
        </div>
      </header>
      <div
        aria-hidden="true"
        className="flex-col gap-0.5"
        style={{ display: 'var(--lg-hero-ribbon)' }}
      >
        <div className="mb-0.5 h-[3px] bg-[#c8102e]" />
        <div className="h-[3px] bg-[color-mix(in_oklab,#1d428a_50%,white)]" />
      </div>
    </>
  )
}

/** A switch on the band: the band's own colours, the league's skew. */
export function BandSwitch<T extends string | boolean>({
  label,
  options,
  value,
  onChange,
  size = 'md',
  className
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  /** md: the home's figures switch; sm: a quieter one beside a title. */
  size?: 'md' | 'sm'
  className?: string
}): React.JSX.Element {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'lg-skew inline-flex gap-[3px] self-start rounded-[var(--lg-pill)] p-[3px]',
        className
      )}
      style={{ border: '1px solid var(--lg-hero-line)' }}
    >
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'group cursor-pointer rounded-[var(--lg-pill)] outline-none',
              size === 'md' ? 'h-[30px] px-4 text-[13px]' : 'h-[26px] px-[11px] text-[12.5px]',
              on ? 'font-bold' : 'font-semibold'
            )}
            style={
              on
                ? {
                    backgroundColor: 'var(--lg-seg-on)',
                    backgroundImage: 'var(--lg-gloss)',
                    color: 'var(--lg-seg-on-fg)'
                  }
                : { color: 'var(--lg-hero-fg)' }
            }
          >
            {/* The focus ring is the label's, set straight, never the skewed button's. */}
            <span className="lg-unskew rounded-[2px] outline-offset-2 group-focus-visible:outline-2 group-focus-visible:outline-[var(--lg-hero-fg)] group-focus-visible:outline-solid">
              {o.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/**
 * The colleges' court lines on the band, drawn as if painted (D58). They have a box of their own at
 * the band's right, beside the text and clipped to it, so a line never passes behind a word at any
 * width of the window.
 */
function CourtPaint(): React.JSX.Element {
  const line = '3px solid rgb(255 255 255 / 0.85)'
  return (
    <div
      aria-hidden="true"
      data-court-paint=""
      className="pointer-events-none relative -mt-6 -mr-8 -mb-[22px] w-[230px] shrink-0 self-stretch overflow-hidden"
      style={{ display: 'var(--lg-hero-paint)' }}
    >
      <svg width="0" height="0" className="absolute">
        <filter id="lg-paint-edge" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.85"
            numOctaves="2"
            seed="7"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="2.5"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>
      <div className="absolute inset-0" style={{ filter: 'url(#lg-paint-edge)' }}>
        <div
          className="absolute top-[30px] right-[-3px] h-[110px] w-[140px]"
          style={{ border: line, borderRight: 0 }}
        />
        <div
          className="absolute top-[30px] right-[82px] size-[110px] rounded-full"
          style={{ border: line }}
        />
        <div
          className="absolute top-[-170px] right-[-250px] size-[470px] rounded-full"
          style={{ border: line }}
        />
      </div>
    </div>
  )
}

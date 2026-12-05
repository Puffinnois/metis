import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { starPops } from '@/lib/motion'
import { favouriteLabel, useFavourites, useHasFavourites } from '@/lib/stats/favourites'
import { useLeague } from '@/lib/stats/league'
import { starsPlace, starWords, type StarStep } from '@/lib/stats/tray'
import { dropUndo, noteInToast, pushUndo } from '@/lib/undo'
import { cn } from '@/lib/utils'
import type { FavouriteKind } from '@shared/favourites'

/**
 * The static favourite mark (T1601.2): a small filled gold star, shown only for a favourite, never a
 * button. Every screen that lists players or teams where the star is not toggled uses it; a row that
 * is not a favourite gets nothing. `on` is for a caller that already looked it up.
 */
export function FavouriteMark({
  kind,
  id,
  on,
  className
}: {
  kind: FavouriteKind
  id: string | null | undefined
  on?: boolean
  className?: string
}): React.JSX.Element | null {
  const favourites = useFavourites()
  const shown = on ?? (id != null && favourites.isFavourite(kind, id))
  if (!shown) return null
  return (
    <span
      role="img"
      aria-label="Favourite"
      title="Favourite"
      className={cn('inline-flex shrink-0 items-center text-fav', className)}
    >
      <Star aria-hidden="true" className="size-[11px]" fill="currentColor" strokeWidth={1.5} />
    </span>
  )
}

/**
 * A name with the mark before it, for a favourite, cut with an ellipsis where it runs long. Before the
 * name so a long one never hides it, and inside the name's own cell so no column moves.
 */
export function FavouriteName({
  kind,
  id,
  children,
  className
}: {
  kind: FavouriteKind
  id: string | null | undefined
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <span
      className={cn('inline-flex max-w-full min-w-0 items-center gap-1 align-bottom', className)}
    >
      <FavouriteMark kind={kind} id={id} />
      <span className="min-w-0 truncate">{children}</span>
    </span>
  )
}

const SIZES = {
  sm: { box: 'size-4', icon: 'size-3' },
  lg: { box: 'size-7', icon: 'size-[18px]' }
} as const

/**
 * The favourite star (D49): outlined when off, filled with the gold `--fav` when on. A real button
 * that says whose star it is, and whose click stays its own, never opening the row it sits on. With
 * `reveal`, a star that is off shows only while its row (a `group/fav`) is hovered or holds the focus,
 * and keeps its room while hidden, so nothing on the row moves. Outside a favourites provider it is
 * not drawn.
 */
export function FavouriteStar({
  kind,
  id,
  name,
  size = 'sm',
  reveal = false,
  className
}: {
  kind: FavouriteKind
  id: string
  name: string
  size?: keyof typeof SIZES
  reveal?: boolean
  className?: string
}): React.JSX.Element | null {
  const favourites = useFavourites()
  const shown = useHasFavourites()
  const league = useLeague().id
  // The pop (T1908): a pointer press that adds a favourite. Removing one, the keyboard and undo change
  // the colour only. The class is on only while it plays (a timer takes it off: no `animationend` comes
  // at Reduced or Off), so a star kept from one page to the next never pops again on its own.
  const [pops, setPops] = useState(0)
  const [popping, setPopping] = useState(false)
  useEffect(() => {
    if (!popping) return
    const t = setTimeout(() => setPopping(false), POP_MS)
    return () => clearTimeout(t)
  }, [popping, pops])
  if (!shown) return null
  const on = favourites.isFavourite(kind, id)
  const label = favouriteLabel(name, on)
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      data-favourite={on ? 'true' : 'false'}
      onClick={(e) => {
        e.stopPropagation()
        if (starPops(!on)) {
          setPops((n) => n + 1)
          setPopping(true)
        }
        // A step of undo (D59, T1916): a star taken off offers Undo in the toast; one set does not,
        // the star itself shows it.
        const words = starWords(name, on)
        const step: StarStep = { kind, id, name, on }
        const pushed = pushUndo(starsPlace(league), words.label, step, {
          kind: 'lasting',
          ...(words.toast ? { toast: words.toast } : {})
        })
        // A write that fails takes this press's step and its toast away; the failure is said
        // unless a later press of the same star decides what is stored.
        void favourites.toggle(kind, id, name).then((result) => {
          if (result === 'stored') return
          dropUndo(pushed.id)
          if (result === 'failed') noteInToast(words.failed)
        })
      }}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[4px] outline-none focus-visible:shadow-[0_0_0_2px_var(--ring)]',
        SIZES[size].box,
        on ? 'text-fav' : 'text-fg-3 hover:text-fg-2',
        reveal &&
          !on &&
          'opacity-0 group-focus-within/fav:opacity-100 group-hover/fav:opacity-100 focus-visible:opacity-100',
        className
      )}
    >
      <Star
        key={pops}
        aria-hidden="true"
        data-pop={popping ? '' : undefined}
        className={cn(SIZES[size].icon, popping && 'm-pop')}
        fill={on ? 'currentColor' : 'none'}
        strokeWidth={on ? 1.5 : 2}
      />
    </button>
  )
}

/** The pop (base, 160 ms) and a frame's margin. */
const POP_MS = 200

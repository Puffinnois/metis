import { cn } from '@/lib/utils'
import { hexColour, monogram, monogramScale, textOn } from '@/lib/pictures'
import type { LeagueId } from '@shared/leagues'
import { pictureAddress, pictureSizeFor } from '@shared/pictures'
import { density, usePictures } from '@/lib/picturesState'
import { PictureOver } from './Picture'

export interface TeamLogoProps {
  league: LeagueId
  /** The team's id in the league; null draws the monogram. */
  teamId: string | null
  name: string
  /** The team's code, for the monogram ("SEA"); the name's initials without it. */
  code?: string | null
  /** Drawn size in CSS pixels, 16 to 160. */
  size: number
  /** The team's primary and alternate colours (T1902's module gives them); neutral without. */
  color?: string | null
  alternate?: string | null
  /**
   * A logo placed on its own colour (a hero band in the team's colour, a dark ground) sits on a
   * white disc ringed in the alternate colour, so its own colours do not vanish into the ground.
   */
  tile?: boolean
  /** Beside the team's or player's name, which says it already: hidden from assistive technology. */
  decorative?: boolean
  /** Fetched only near the screen, for rows of a long table. */
  lazy?: boolean
  className?: string
}

/**
 * A team's logo (D57), or its monogram when there is none: the code in the team's colours on the disc
 * the logo would take. The logo is fetched by the main process the first time it is shown.
 */
export function TeamLogo({
  league,
  teamId,
  name,
  code,
  size,
  color,
  alternate,
  tile = false,
  decorative = false,
  lazy = false,
  className
}: TeamLogoProps): React.JSX.Element {
  const { on } = usePictures()
  const primary = hexColour(color)
  const second = hexColour(alternate)
  // On a tile the logo takes three quarters of the disc, as on the design's boards.
  const inner = tile ? Math.round(size * 0.74) : size
  const src =
    on && teamId ? pictureAddress('team', league, teamId, pictureSizeFor(inner, density())) : null
  const text = monogram(code, name)
  const ring = second ? `0 0 0 ${size >= 40 ? 2 : 1}px ${second}` : '0 0 0 1px var(--line)'
  const fallback = (
    <span
      aria-hidden="true"
      data-picture-fallback="monogram"
      className={cn(
        'flex size-full items-center justify-center rounded-full font-cond font-extrabold leading-none tracking-[0.02em]',
        !primary && 'bg-panel-2 text-fg-2'
      )}
      style={{
        fontSize: Math.max(8, Math.round(size * monogramScale(text))),
        ...(primary && { background: primary, color: textOn(primary) }),
        boxShadow: ring
      }}
    >
      {text}
    </span>
  )
  return (
    <span
      {...(decorative
        ? { 'aria-hidden': true }
        : { role: 'img', 'aria-label': `${name} logo`, title: name })}
      data-picture="team"
      className={cn('relative inline-flex flex-none items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <PictureOver
        src={src}
        fallback={fallback}
        lazy={lazy}
        imgClassName={cn('object-contain', tile && 'rounded-full bg-white')}
        imgStyle={
          tile
            ? {
                width: size,
                height: size,
                padding: Math.round((size - inner) / 2),
                boxShadow: ring,
                backgroundImage:
                  'linear-gradient(180deg, rgba(255,255,255,0) 55%, rgba(16,19,26,0.1))'
              }
            : { width: size, height: size }
        }
      />
    </span>
  )
}

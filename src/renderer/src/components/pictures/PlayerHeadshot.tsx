import { cn } from '@/lib/utils'
import { hexColour, initials, textOn } from '@/lib/pictures'
import type { LeagueId } from '@shared/leagues'
import { pictureAddress, pictureSizeFor } from '@shared/pictures'
import { density, usePictures } from '@/lib/picturesState'
import { PictureOver } from './Picture'

export interface PlayerHeadshotProps {
  league: LeagueId
  /** The player's id in the league; null draws the initials. */
  playerId: string | null
  name: string
  /** Drawn size in CSS pixels: the disc's diameter, 20 to 160. */
  size: number
  /** Their team's colours (T1902's module gives them); neutral without. */
  color?: string | null
  /** A small logo at the disc's lower right (the design's badge), such as a `TeamLogo` tile. */
  badge?: React.ReactNode
  className?: string
}

/**
 * A player's headshot (D57) on a disc, cropped from the top, or their initials on the same disc when
 * ESPN has none (most players before about 2010). The photo's transparent ground shows the team's
 * colour, softened, behind it.
 */
export function PlayerHeadshot({
  league,
  playerId,
  name,
  size,
  color,
  badge,
  className
}: PlayerHeadshotProps): React.JSX.Element {
  const { on } = usePictures()
  const primary = hexColour(color)
  const src =
    on && playerId
      ? pictureAddress('player', league, playerId, pictureSizeFor(size, density()))
      : null
  const fallback = (
    <span
      aria-hidden="true"
      data-picture-fallback="initials"
      className={cn(
        'flex size-full items-center justify-center rounded-full font-semibold leading-none',
        !primary && 'bg-panel-2 text-fg-2 shadow-[0_0_0_1px_var(--line)]'
      )}
      style={{
        fontSize: Math.max(8, Math.round(size * 0.38)),
        ...(primary && { background: primary, color: textOn(primary) })
      }}
    >
      {initials(name)}
    </span>
  )
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      data-picture="player"
      className={cn('relative inline-flex flex-none', className)}
      style={{ width: size, height: size }}
    >
      <span
        className="relative flex size-full items-center justify-center overflow-hidden rounded-full"
        style={{
          background: primary
            ? `color-mix(in oklab, ${primary} 34%, var(--panel-2))`
            : 'var(--panel-2)'
        }}
      >
        <PictureOver
          src={src}
          fallback={fallback}
          imgClassName="size-full object-cover object-top"
        />
      </span>
      {badge && (
        <span
          className="absolute flex items-center justify-center"
          style={{ right: -size * 0.1, bottom: -size * 0.06 }}
        >
          {badge}
        </span>
      )}
    </span>
  )
}

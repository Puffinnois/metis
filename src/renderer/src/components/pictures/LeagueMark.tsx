import { cn } from '@/lib/utils'
import type { LeagueId } from '@shared/leagues'
import { pictureAddress, pictureSizeFor } from '@shared/pictures'
import { density, usePictures } from '@/lib/picturesState'
import { PictureOver } from './Picture'

/**
 * A league's own mark (D57: the one address not read from the data, a constant in the registry), or
 * its name where there is none or pictures are off.
 */
export function LeagueMark({
  league,
  name,
  size,
  className
}: {
  league: LeagueId
  name: string
  size: number
  className?: string
}): React.JSX.Element {
  const { on } = usePictures()
  const src = on ? pictureAddress('league', league, '', pictureSizeFor(size, density())) : null
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      data-picture="league"
      className={cn('relative inline-flex flex-none items-center justify-center', className)}
      style={{ minWidth: size, height: size }}
    >
      <PictureOver
        src={src}
        fallback={
          <span data-picture-fallback="name" className="font-cond text-[13px] font-bold">
            {name}
          </span>
        }
        imgClassName="object-contain"
        imgStyle={{ width: size, height: size }}
      />
    </span>
  )
}

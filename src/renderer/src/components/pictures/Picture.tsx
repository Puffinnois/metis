import { useState } from 'react'
import { cn } from '@/lib/utils'

/**
 * An image laid over its fallback: the fallback shows until the image has loaded, and stays when it
 * fails (no address, a 404, a refusal, a broken file, pictures turned off in the meantime). Nothing
 * moves when it arrives; it fades in over the same box.
 */
export function PictureOver({
  src,
  fallback,
  imgClassName,
  imgStyle,
  lazy = false
}: {
  src: string | null
  fallback: React.ReactNode
  imgClassName?: string
  imgStyle?: React.CSSProperties
  /** Fetched only when near the screen: for a picture repeated down a long table. */
  lazy?: boolean
}): React.JSX.Element {
  const [loaded, setLoaded] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const showing = src !== null && loaded === src && failed !== src
  return (
    <>
      {!showing && fallback}
      {src !== null && failed !== src && (
        <img
          src={src}
          alt=""
          draggable={false}
          loading={lazy ? 'lazy' : undefined}
          decoding="async"
          onLoad={() => setLoaded(src)}
          onError={() => setFailed(src)}
          className={cn(
            // The motion tokens' base duration: none at Off (T1908).
            'pointer-events-none select-none transition-opacity duration-[var(--motion-base)]',
            showing ? 'opacity-100' : 'absolute opacity-0',
            imgClassName
          )}
          style={imgStyle}
        />
      )}
    </>
  )
}

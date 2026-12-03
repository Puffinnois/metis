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
  imgStyle
}: {
  src: string | null
  fallback: React.ReactNode
  imgClassName?: string
  imgStyle?: React.CSSProperties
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
          decoding="async"
          onLoad={() => setLoaded(src)}
          onError={() => setFailed(src)}
          className={cn(
            'pointer-events-none select-none transition-opacity duration-150',
            showing ? 'opacity-100' : 'absolute opacity-0',
            imgClassName
          )}
          style={imgStyle}
        />
      )}
    </>
  )
}

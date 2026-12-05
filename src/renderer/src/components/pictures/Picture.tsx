import { useState } from 'react'
import { arrivingFades, useVisit } from '@/lib/motion'
import { cn } from '@/lib/utils'

/**
 * An image laid over its fallback: the fallback shows until the image has loaded, and stays when it
 * fails (no address, a 404, a refusal, a broken file, pictures turned off in the meantime). Nothing
 * moves when it arrives. Arriving within the opening of a page opened by the pointer (its reveal's
 * window), it fades in over the same box (T1908). Later (a row's picture loaded on a scroll), on a page
 * reached by a key, at Off, or where the image was already loaded when drawn, it replaces the fallback
 * at once.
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
  // An image the browser already holds is complete when it is drawn: it never fades.
  const [ready, setReady] = useState<string | null>(null)
  // Whether it fades is decided when it arrives.
  const [fading, setFading] = useState<string | null>(null)
  const visit = useVisit()
  const showing = src !== null && (loaded === src || ready === src) && failed !== src
  const fades = fading === src && ready !== src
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
          ref={(el) => {
            if (el && el.complete && el.naturalWidth > 0 && loaded !== src) setReady(src)
          }}
          onLoad={() => {
            setLoaded(src)
            setFading(arrivingFades(visit) ? src : null)
          }}
          onError={() => setFailed(src)}
          className={cn(
            'pointer-events-none select-none',
            // The motion tokens' base duration: none at Off (T1908).
            fades && 'transition-opacity duration-[var(--motion-base)]',
            showing ? 'opacity-100' : 'absolute opacity-0',
            imgClassName
          )}
          style={imgStyle}
        />
      )}
    </>
  )
}

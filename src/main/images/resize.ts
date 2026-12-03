import { nativeImage } from 'electron'
import { PICTURE_SIZES, type PictureKind, type PictureSize } from '@shared/pictures'
import type { Resizer } from './cache'
import { MAX_SIDE_PX } from './dimensions'

/**
 * The pixel size a picture is kept at. A logo fits its longer side to the size, since it is drawn
 * whole; a headshot fits its shorter side, since it is drawn cropped to a disc (600 × 436 becomes
 * 88 × 64 for a row, 440 × 320 for a hero). Never enlarged.
 */
export function keptSize(
  width: number,
  height: number,
  kind: PictureKind,
  size: PictureSize
): { width: number; height: number } {
  const box = PICTURE_SIZES[size]
  const side = kind === 'player' ? Math.min(width, height) : Math.max(width, height)
  const scale = Math.min(1, box / side)
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale))
  }
}

/** What the resizer needs of a decoded image: Electron's `NativeImage`, or a test's stand-in. */
export interface DecodedImage {
  isEmpty(): boolean
  getSize(): { width: number; height: number }
  resize(options: { width: number; height: number; quality: 'best' }): DecodedImage
  toPNG(): Buffer
}

/**
 * Resizes with the decoder given. The fetcher refuses an image whose header names more than 4,096 px
 * a side, but a header it cannot read (an odd JPEG) lets the image through; so the decoder's own size
 * is checked here as well, before anything is resized, and an image with no size is refused.
 */
export function resizeWith(decode: (bytes: Buffer) => DecodedImage): Resizer {
  return (bytes, kind, sizes) => {
    const image = decode(bytes)
    if (image.isEmpty()) return null
    const { width, height } = image.getSize()
    if (!width || !height || width < 8 || height < 8) return null
    if (width > MAX_SIDE_PX || height > MAX_SIDE_PX) return null
    const out: Partial<Record<PictureSize, Buffer>> = {}
    for (const size of sizes) {
      const to = keptSize(width, height, kind, size)
      const scaled =
        to.width === width && to.height === height
          ? image
          : image.resize({ width: to.width, height: to.height, quality: 'best' })
      out[size] = scaled.toPNG()
    }
    return out
  }
}

/**
 * Electron's own image code: decodes the PNG or JPEG, scales with its best filter and writes PNG,
 * which keeps the transparent backgrounds every ESPN logo and headshot has. Nothing to install.
 * An image it cannot decode, or one too small or too large to be a picture, is null.
 */
export const resizeWithElectron: Resizer = resizeWith((bytes) =>
  nativeImage.createFromBuffer(bytes)
)

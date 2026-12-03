/**
 * An image's width and height read from its header, before anything decodes it: PNG, JPEG, WebP and
 * GIF. Null when the header is not one of those or is cut short; the resizer then decides.
 */

/** Past this many pixels a side an image is not a logo or a headshot, and is not decoded. */
export const MAX_SIDE_PX = 4096

export interface Dimensions {
  width: number
  height: number
}

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

export function imageDimensions(b: Buffer): Dimensions | null {
  // PNG: the IHDR chunk comes first, its width and height at bytes 16 and 20.
  if (b.length >= 24 && b.subarray(0, 8).equals(PNG_SIGNATURE)) {
    if (b.toString('latin1', 12, 16) !== 'IHDR') return null
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
  }
  // GIF: the logical screen's size, little-endian, at byte 6.
  if (
    b.length >= 10 &&
    (b.toString('latin1', 0, 6) === 'GIF87a' || b.toString('latin1', 0, 6) === 'GIF89a')
  ) {
    return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) }
  }
  // WebP: a RIFF file whose first chunk is VP8, VP8L or VP8X.
  if (
    b.length >= 30 &&
    b.toString('latin1', 0, 4) === 'RIFF' &&
    b.toString('latin1', 8, 12) === 'WEBP'
  ) {
    const chunk = b.toString('latin1', 12, 16)
    if (chunk === 'VP8 ') {
      return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff }
    }
    if (chunk === 'VP8L') {
      const bits = b.readUInt32LE(21)
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
    }
    if (chunk === 'VP8X') {
      return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 }
    }
    return null
  }
  // JPEG: walk the segments to the first start-of-frame marker.
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null
      const marker = b[i + 1]
      // Fill bytes before a marker.
      if (marker === 0xff) {
        i += 1
        continue
      }
      const length = b.readUInt16BE(i + 2)
      const isFrame =
        marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
      if (isFrame) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) }
      i += 2 + length
    }
    return null
  }
  return null
}

/** True when the header names a side past the limit. */
export function tooLarge(b: Buffer, max = MAX_SIDE_PX): boolean {
  const d = imageDimensions(b)
  return d !== null && (d.width > max || d.height > max)
}

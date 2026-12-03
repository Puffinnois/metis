import { describe, expect, it } from 'vitest'
import { imageDimensions, MAX_SIDE_PX, tooLarge } from '@main/images/dimensions'
import { jpeg, png } from './server'

/** A WebP with a VP8X chunk of the size given. */
function webp(width: number, height: number): Buffer {
  const b = Buffer.alloc(40)
  b.write('RIFF', 0, 'latin1')
  b.write('WEBP', 8, 'latin1')
  b.write('VP8X', 12, 'latin1')
  b.writeUIntLE(width - 1, 24, 3)
  b.writeUIntLE(height - 1, 27, 3)
  return b
}

function gif(width: number, height: number): Buffer {
  const b = Buffer.alloc(16)
  b.write('GIF89a', 0, 'latin1')
  b.writeUInt16LE(width, 6)
  b.writeUInt16LE(height, 8)
  return b
}

describe('an image’s size, read from its header', () => {
  it('reads PNG, JPEG, WebP and GIF', () => {
    expect(imageDimensions(png(600, 436))).toEqual({ width: 600, height: 436 })
    expect(imageDimensions(jpeg(500, 400))).toEqual({ width: 500, height: 400 })
    expect(imageDimensions(webp(320, 240))).toEqual({ width: 320, height: 240 })
    expect(imageDimensions(gif(64, 32))).toEqual({ width: 64, height: 32 })
  })

  it('knows nothing of a header it cannot read, and leaves it to the resizer', () => {
    expect(imageDimensions(Buffer.from('this is not a png at all'))).toBeNull()
    expect(imageDimensions(Buffer.alloc(0))).toBeNull()
    expect(tooLarge(Buffer.from('nothing'))).toBe(false)
    // A JPEG with a stray byte between segments still decodes, but its header reads as no size: the
    // resizer must then check the decoded size itself.
    expect(imageDimensions(jpeg(8000, 8000, true))).toBeNull()
    expect(tooLarge(jpeg(8000, 8000, true))).toBe(false)
  })

  it('calls an image past 4,096 px a side too large', () => {
    expect(MAX_SIDE_PX).toBe(4096)
    expect(tooLarge(png(4096, 4096))).toBe(false)
    expect(tooLarge(png(5000, 10))).toBe(true)
    expect(tooLarge(jpeg(10, 8000))).toBe(true)
    expect(tooLarge(webp(4097, 2))).toBe(true)
  })
})

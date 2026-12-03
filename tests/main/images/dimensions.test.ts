import { describe, expect, it } from 'vitest'
import { imageDimensions, MAX_SIDE_PX, tooLarge } from '@main/images/dimensions'
import { png } from './server'

/** A JPEG's start, an APP0 segment, then a baseline frame of the size given. */
function jpeg(width: number, height: number): Buffer {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, ...Buffer.alloc(14)])
  const sof = Buffer.alloc(19)
  sof.writeUInt8(0xff, 0)
  sof.writeUInt8(0xc0, 1)
  sof.writeUInt16BE(17, 2)
  sof.writeUInt8(8, 4)
  sof.writeUInt16BE(height, 5)
  sof.writeUInt16BE(width, 7)
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.alloc(10)])
}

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
  })

  it('calls an image past 4,096 px a side too large', () => {
    expect(MAX_SIDE_PX).toBe(4096)
    expect(tooLarge(png(4096, 4096))).toBe(false)
    expect(tooLarge(png(5000, 10))).toBe(true)
    expect(tooLarge(jpeg(10, 8000))).toBe(true)
    expect(tooLarge(webp(4097, 2))).toBe(true)
  })
})

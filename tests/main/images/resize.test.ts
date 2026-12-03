import { describe, expect, it, vi } from 'vitest'

// The resizer's own logic is tested with a stand-in decoder; Electron's is not loaded here.
vi.mock('electron', () => ({ nativeImage: { createFromBuffer: vi.fn() } }))

import { keptSize, resizeWith, type DecodedImage } from '@main/images/resize'
import { imageDimensions } from '@main/images/dimensions'
import { jpeg } from './server'

/** A decoded image of the size given, recording the sizes it was scaled to. */
function decoded(width: number, height: number, scaled: string[] = []): DecodedImage {
  return {
    isEmpty: () => width === 0 && height === 0,
    getSize: () => ({ width, height }),
    resize: ({ width: w, height: h }) => {
      scaled.push(`${w}x${h}`)
      return decoded(w, h, scaled)
    },
    toPNG: () => Buffer.from(`${width}x${height}`)
  }
}

describe('resizing a picture (D57)', () => {
  it('scales to each size asked, never enlarging', () => {
    const scaled: string[] = []
    const resize = resizeWith(() => decoded(600, 436, scaled))
    const out = resize(Buffer.from('x'), 'player', ['s', 'l'])
    expect(out?.s?.toString()).toBe('88x64')
    expect(out?.l?.toString()).toBe('440x320')
    expect(scaled).toEqual(['88x64', '440x320'])
    expect(keptSize(40, 40, 'team', 'l')).toEqual({ width: 40, height: 40 })
  })

  it('refuses an image whose header gave no size but which decodes past 4,096 px a side', () => {
    const bytes = jpeg(8000, 8000, true)
    expect(imageDimensions(bytes)).toBeNull()
    const scaled: string[] = []
    const resize = resizeWith(() => decoded(8000, 8000, scaled))
    expect(resize(bytes, 'team', ['s', 'm', 'l'])).toBeNull()
    // Refused before anything was scaled.
    expect(scaled).toEqual([])
    expect(resizeWith(() => decoded(4096, 4096))(bytes, 'team', ['s'])).not.toBeNull()
    expect(resizeWith(() => decoded(4097, 10))(bytes, 'team', ['s'])).toBeNull()
  })

  it('refuses an image with no size, an empty one, or one too small to be a picture', () => {
    expect(resizeWith(() => decoded(0, 0))(Buffer.from('x'), 'team', ['s'])).toBeNull()
    const noSize: DecodedImage = { ...decoded(64, 64), getSize: () => ({ width: 0, height: 64 }) }
    expect(resizeWith(() => noSize)(Buffer.from('x'), 'team', ['s'])).toBeNull()
    expect(resizeWith(() => decoded(7, 64))(Buffer.from('x'), 'team', ['s'])).toBeNull()
  })
})

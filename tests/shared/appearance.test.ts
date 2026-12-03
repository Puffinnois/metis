import { describe, expect, it } from 'vitest'
import { cleanPatch } from '@shared/appearance'

describe('a change to the appearance from the window', () => {
  it('keeps only the options as offered', () => {
    expect(
      cleanPatch({
        theme: 'system',
        intensity: 'immersive',
        shine: false,
        motion: 'off',
        leagueStyles: true
      })
    ).toEqual({
      theme: 'system',
      intensity: 'immersive',
      shine: false,
      motion: 'off',
      leagueStyles: true
    })
    expect(
      cleanPatch({ theme: 'sepia', intensity: 3, shine: 'no', motion: null, extra: 1 })
    ).toEqual({})
    expect(cleanPatch(null)).toEqual({})
    expect(cleanPatch('dark')).toEqual({})
  })
})

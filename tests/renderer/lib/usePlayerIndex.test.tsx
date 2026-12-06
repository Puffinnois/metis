// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { api } from '@/lib/api'
import { forgetKept } from '@/lib/stats/kept'
import { usePlayerIndex } from '@/lib/stats/useStats'

vi.mock('@/lib/api', () => ({ api: { stats: { playerIndex: vi.fn() } } }))

afterEach(() => {
  forgetKept()
  vi.clearAllMocks()
})

// B5 of the box's verifier: read again after a refresh (a new version), the last read's error is
// no news. While reading, the hook says it is reading alone, so the box never shows "Players could
// not be read" beside "Reading the players…".
describe('the player index read again', () => {
  it('gives no error while it is read again, only the reading', async () => {
    vi.mocked(api.stats.playerIndex)
      .mockRejectedValueOnce(new Error('the file is busy'))
      .mockReturnValueOnce(new Promise(() => {}))
    const { result, rerender } = renderHook(({ v }) => usePlayerIndex(true, v), {
      initialProps: { v: 'b1' }
    })
    await waitFor(() => expect(result.current.error).toContain('the file is busy'))
    expect(result.current.loading).toBe(false)
    rerender({ v: 'b2' })
    expect(result.current).toMatchObject({ loading: true, error: null })
  })
})

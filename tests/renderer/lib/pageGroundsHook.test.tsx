// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { usePageGrounds } from '@/lib/pageGrounds'

/**
 * jsdom resolves no CSS variable and draws on no canvas, so both are stood in for: the swatch's
 * colour follows the root's theme mark, and the canvas reads back the rgb() it was given.
 */
let reads = 0
beforeEach(() => {
  reads = 0
  document.documentElement.dataset.theme = 'light'
  const real = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => {
    if (el.tagName !== 'SPAN') return real(el)
    reads++
    const dark = document.documentElement.dataset.theme === 'dark'
    return { color: dark ? 'rgb(18, 24, 38)' : 'rgb(250, 250, 248)' } as CSSStyleDeclaration
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
    let fill = '#000'
    return {
      clearRect: () => {},
      fillRect: () => {},
      set fillStyle(v: string) {
        fill = v
      },
      get fillStyle() {
        return fill
      },
      getImageData: () => {
        const m = /rgb\((\d+), (\d+), (\d+)\)/.exec(fill)
        return { data: m ? [+m[1], +m[2], +m[3], 255] : [0, 0, 0, 255] }
      }
    } as unknown as CanvasRenderingContext2D
  } as never)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete document.documentElement.dataset.theme
})

describe('usePageGrounds', () => {
  it('reads the grounds once, keeps them across renders, and reads again when the root’s marks change', async () => {
    const { result, rerender } = renderHook(() => usePageGrounds())
    expect(result.current?.length).toBe(3)
    const light = result.current![0][0]
    expect(light).toBeGreaterThan(0.9)
    // Read at the first render, then once more when the first screen subscribes, since a mark may
    // have changed in between (3 grounds each time); never again while nothing changes.
    const once = reads
    expect(once).toBe(6)
    rerender()
    rerender()
    expect(reads).toBe(once)
    document.documentElement.dataset.theme = 'dark'
    await waitFor(() => expect(result.current![0][0]).toBeLessThan(0.3))
    expect(reads).toBe(once + 3)
  })
})

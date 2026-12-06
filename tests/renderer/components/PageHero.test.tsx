// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { HeroNumber, PageHero } from '@/components/stats/PageHero'
import { DoorProvider } from '@/lib/stats/doorway'
import type { MetricInfo } from '@shared/stats/types'
import { catalogueFixture } from '../../fixtures/catalogue'
import { forgetMotion, setCarried, setLastInput, VisitProvider, type Visit } from '@/lib/motion'

/** Frames run by hand, so a cancelled one is seen not to run. */
let frames = new Map<number, FrameRequestCallback>()
let next = 0
const flush = (): void => {
  const due = [...frames.values()]
  frames = new Map()
  act(() => due.forEach((cb) => cb(0)))
}

beforeEach(() => {
  forgetMotion()
  setLastInput('pointer')
  document.documentElement.dataset.motion = 'full'
  frames = new Map()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.set(++next, cb)
    return next
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.motion
  document.body.innerHTML = ''
})

const visit = (id: number): Visit => ({ id, key: `page ${id}`, live: true, at: performance.now() })

function Hero({ v }: { v: Visit }): React.JSX.Element {
  return (
    <VisitProvider value={v}>
      <PageHero
        title="Victor Wembanyama"
        media={
          <div data-picture="portrait">
            <img alt="" />
          </div>
        }
      />
    </VisitProvider>
  )
}

const carry = (): HTMLElement => {
  const ghost = document.createElement('span')
  setCarried({
    kind: 'player',
    from: { x: 50, y: 350, w: 56, h: 56 },
    ghost,
    at: performance.now()
  })
  return ghost
}
const picture = (): HTMLElement =>
  document.querySelector('[data-picture="portrait"]') as HTMLElement
const box = (): void => {
  picture().getBoundingClientRect = () =>
    ({ left: 332, top: 109, width: 172, height: 126 }) as DOMRect
}

describe('the hero’s arrival, through the page hero', () => {
  it('comes out the same when its effect runs twice, as StrictMode runs it: the copy travels', () => {
    const ghost = carry()
    render(
      <StrictMode>
        <Hero v={visit(1)} />
      </StrictMode>
    )
    box()
    flush()
    expect(ghost.isConnected).toBe(true)
    expect(document.querySelectorAll('[data-carry-ghost]')).toHaveLength(1)
    expect(picture().classList.contains('m-under')).toBe(true)
    // Landed, the image ready: the hero's own picture is shown.
    ghost.dispatchEvent(new Event('animationend'))
    expect(picture().classList.contains('m-under')).toBe(false)
    expect(picture().classList.contains('m-arrive')).toBe(true)
  })

  it('ends a travel under way completely when the next visit starts', () => {
    const ghost = carry()
    const { rerender } = render(<Hero v={visit(1)} />)
    box()
    flush()
    expect(ghost.isConnected).toBe(true)
    // Another player pressed in the rail before the copy lands.
    rerender(<Hero v={visit(2)} />)
    expect(ghost.isConnected).toBe(false)
    expect(picture().classList.contains('m-under')).toBe(false)
    expect(picture().classList.contains('m-arrive')).toBe(false)
    // The old copy's landing, if it came, does nothing.
    ghost.dispatchEvent(new Event('animationend'))
    expect(picture().classList.contains('m-arrive')).toBe(false)
  })

  it('leaves the picture shown when cancelled before the travel starts, and removes the copy on unmount', () => {
    const ghost = carry()
    const { rerender, unmount } = render(<Hero v={visit(1)} />)
    // The next visit before the first frame: nothing hidden is left.
    rerender(<Hero v={visit(2)} />)
    expect(picture().classList.contains('m-under')).toBe(false)
    flush()
    expect(ghost.isConnected).toBe(false)
    const second = carry()
    rerender(<Hero v={visit(3)} />)
    box()
    flush()
    expect(second.isConnected).toBe(true)
    unmount()
    expect(second.isConnected).toBe(false)
  })
})

describe('a headline figure and its stand-in', () => {
  it('a stand-in drawn while the page loads takes no part: the first real figure rolls in full', () => {
    vi.useFakeTimers({ toFake: ['performance'] })
    try {
      const v = visit(4)
      const { rerender, container } = render(
        <VisitProvider value={v}>
          <HeroNumber key="pending-0" value="00.0" label="Points" />
        </VisitProvider>
      )
      expect(container.querySelector('.m-roll')).toBeNull()
      // The overview arrives 600 ms later, past a window the stand-in would have opened.
      vi.advanceTimersByTime(600)
      rerender(
        <VisitProvider value={v}>
          <HeroNumber key="pts" value="28.6" label="Points" scope="s" />
        </VisitProvider>
      )
      const chars = [...container.querySelectorAll<HTMLElement>('.m-roll')]
      expect(chars).toHaveLength(4)
      expect(chars[0].style.getPropertyValue('--m-delay')).toBe('0ms')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('a headline figure’s name (T1910)', () => {
  const PTS = {
    ...catalogueFixture().find((m) => m.id === 'pts')!,
    id: 'pts',
    short: 'PTS',
    label: 'Points',
    entity: 'player',
    description: 'Points scored.'
  } as MetricInfo
  const edey = { entity: 'player' as const, id: '4600663', name: 'Zach Edey' }
  const shell = { onBoard: vi.fn(), onChart: vi.fn(), onTrend: vi.fn(), onGlossary: vi.fn() }

  it('is the statistic’s doorway, and the figure keeps its own title', () => {
    render(
      <DoorProvider value={shell}>
        <HeroNumber value="25.2" label="Points" title="91st percentile" info={PTS} door={edey} />
      </DoorProvider>
    )
    const name = document.querySelector<HTMLElement>('[data-metric-door="pts"]')!
    expect(name.textContent).toBe('Points')
    expect(name.closest('[title]')).toBeNull()
    expect(document.querySelector('[data-hero-figure]')!.getAttribute('title')).toBe(
      '91st percentile'
    )
    fireEvent.click(name)
    const card = document.querySelector<HTMLElement>('[data-door-card="pts"]')!
    expect(
      [...card.querySelectorAll<HTMLElement>('[data-door]')].map((d) => d.dataset.door)
    ).toEqual(['L', 'C', 'T', 'G'])
    fireEvent.click(card.querySelector<HTMLElement>('[data-door="T"]')!)
    expect(shell.onTrend).toHaveBeenCalledWith(edey, 'pts')
  })

  it('offers no rank or place: a player outside the pool, unranked on the page, is not given one', () => {
    render(
      <DoorProvider value={shell}>
        <HeroNumber value="25.2" label="Points" info={PTS} door={edey} />
      </DoorProvider>
    )
    fireEvent.click(document.querySelector<HTMLElement>('[data-metric-door="pts"]')!)
    const card = document.querySelector<HTMLElement>('[data-door-card="pts"]')!
    expect(card.textContent).not.toMatch(/rank|percentile|place|\d+(st|nd|rd|th)\b/i)
  })

  it('is plain text with no statistic, as a stand-in while the page reads', () => {
    render(
      <DoorProvider value={shell}>
        <HeroNumber value="—" label="Points" door={edey} />
      </DoorProvider>
    )
    expect(document.querySelector('[data-metric-door]')).toBeNull()
  })
})

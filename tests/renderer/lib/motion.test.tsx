// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import {
  MotionVisits,
  REVEAL_OPEN_MS,
  arrivingFades,
  claimReveal,
  forgetMotion,
  growDelay,
  heroArrival,
  lastInput,
  motionLevel,
  noteReturn,
  notePick,
  picksMade,
  playOnce,
  sameOpening,
  setCarried,
  setLastInput,
  settleShown,
  starPops,
  takeCarried,
  travelTo,
  trayRises,
  useReveal,
  VisitProvider,
  type Carried,
  type Visit
} from '@/lib/motion'
import { rollMs } from '@/lib/rolling'
import { RollingFigure } from '@/components/stats/RollingFigure'

beforeEach(() => {
  forgetMotion()
  delete document.documentElement.dataset.motion
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const visit = (id: number, live = true): Visit => ({ id, key: `page ${id}`, live })

describe('the motion level', () => {
  it("is the reader's choice, else the system's reduced-motion setting", () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') }))
    expect(motionLevel()).toBe('reduced')
    document.documentElement.dataset.motion = 'full'
    expect(motionLevel()).toBe('full')
    document.documentElement.dataset.motion = 'off'
    expect(motionLevel()).toBe('off')
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    delete document.documentElement.dataset.motion
    expect(motionLevel()).toBe('full')
  })
})

describe('the last input', () => {
  it('is noted before any handler: a pointer press, or a key that is not a modifier alone', () => {
    fireEvent.pointerDown(document.body, { button: 0, pointerType: 'mouse' })
    expect(lastInput()).toBe('pointer')
    fireEvent.keyDown(document.body, { key: 'Shift' })
    expect(lastInput()).toBe('pointer')
    fireEvent.keyDown(document.body, { key: 'j' })
    expect(lastInput()).toBe('key')
  })
})

describe('a surface revealed once a visit', () => {
  it('moves only on a live visit, the first element first', () => {
    expect(claimReveal(visit(1, false), 'bars', 0)).toBeNull()
    expect(claimReveal(visit(2), 'bars', 0)).toEqual({ place: 0, since: 0 })
    expect(claimReveal(visit(2), 'bars', 3)).toEqual({ place: 1, since: 3 })
    expect(claimReveal(visit(2), 'chart', 5)).toEqual({ place: 0, since: 0 })
  })

  it('takes in what is drawn while it runs, where it has got to; later, nothing moves', () => {
    claimReveal(visit(3), 'bars', 100)
    // A part re-mounted as the page's last reads arrive joins the reveal part-way.
    expect(claimReveal(visit(3), 'bars', 370)).toEqual({ place: 1, since: 270 })
    // A row drawn on a scroll, a sort, a filter or a new scope, once the reveal is over.
    expect(claimReveal(visit(3), 'bars', 100 + REVEAL_OPEN_MS + 1)).toBeNull()
    // The next page reveals again.
    expect(claimReveal(visit(4), 'bars', 2000)).toEqual({ place: 0, since: 0 })
  })

  it('staggers bars 40 ms apart, the first ten, less the time already run', () => {
    expect(growDelay(0)).toBe('0ms')
    expect(growDelay(3)).toBe('120ms')
    expect(growDelay(25)).toBe('400ms')
    expect(growDelay(1, 270)).toBe('-230ms')
  })
})

/** A page's bars: each element's part in the page's first reveal, as the page draws it. */
function Bars({ n }: { n: number }): React.JSX.Element {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <Bar key={i} i={i} />
      ))}
    </>
  )
}
function Bar({ i }: { i: number }): React.JSX.Element {
  const { place, key } = useReveal('bars')
  return (
    <span
      key={key}
      data-testid={`bar${i}`}
      className={place === null ? undefined : 'm-grow'}
      data-place={place === null ? 'none' : String(place)}
    />
  )
}
/** Pages of bars; `keep`: the same bar components from one page to the next (another player's page). */
function Pages({ keep = false }: { keep?: boolean }): React.JSX.Element {
  const [page, setPage] = useState('a')
  const [n, setN] = useState(3)
  return (
    <>
      <button type="button" onClick={() => setPage(page === 'a' ? 'b' : 'a')}>
        page
      </button>
      <button type="button" onClick={() => setN(n + 1)}>
        more
      </button>
      <MotionVisits page={page}>
        <Bars key={keep ? 'kept' : page} n={n} />
      </MotionVisits>
    </>
  )
}
const places = (): string[] =>
  screen.getAllByTestId(/^bar/).map((b) => b.getAttribute('data-place') as string)

describe('"once" is per page opened', () => {
  it('reveals a page opened at launch or by the pointer; a re-render never starts it again', () => {
    render(<Pages />)
    expect(places()).toEqual(['0', '1', '2'])
    setLastInput('pointer')
    fireEvent.click(screen.getByText('page'))
    expect(places()).toEqual(['0', '1', '2'])
  })

  it('draws a page reached by a key, or returned to by Back, at once', () => {
    render(<Pages />)
    setLastInput('key')
    fireEvent.click(screen.getByText('page'))
    expect(places()).toEqual(['none', 'none', 'none'])
    setLastInput('pointer')
    noteReturn()
    fireEvent.click(screen.getByText('page'))
    expect(places()).toEqual(['none', 'none', 'none'])
    // The return is spent: the next page opened by the pointer reveals again.
    fireEvent.click(screen.getByText('page'))
    expect(places()).toEqual(['0', '1', '2'])
  })

  it('draws a row added after the reveal at its width at once', () => {
    vi.useFakeTimers({ toFake: ['performance'] })
    try {
      render(<Pages />)
      vi.advanceTimersByTime(REVEAL_OPEN_MS + 50)
      fireEvent.click(screen.getByText('more'))
      expect(places()).toEqual(['0', '1', '2', 'none'])
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('the star and the tray', () => {
  it('the star pops only on a pointer press that adds a favourite', () => {
    setLastInput('pointer')
    expect(starPops(true)).toBe(true)
    expect(starPops(false)).toBe(false)
    setLastInput('key')
    expect(starPops(true)).toBe(false)
  })

  it('the tray rises when a pointer pick brings it in, and only while it is rising', () => {
    setLastInput('pointer')
    expect(trayRises(0, 1, false)).toBe(true)
    expect(trayRises(1, 2, true)).toBe(true)
    expect(trayRises(1, 2, false)).toBe(false)
    expect(trayRises(1, 0, true)).toBe(false)
    setLastInput('key')
    expect(trayRises(0, 1, false)).toBe(false)
  })

  it('an undo by the pointer bringing the picks back makes no pick, so the tray does not rise', () => {
    setLastInput('pointer')
    expect(trayRises(0, 2, false, false)).toBe(false)
    const before = picksMade()
    notePick()
    expect(picksMade()).toBe(before + 1)
  })
})

describe('a row carried into its page', () => {
  it('lays the pressed picture over the hero picture, fitted inside and centred', () => {
    // A 56 px headshot into the player hero's 172 × 126 portrait box.
    expect(travelTo({ x: 50, y: 350, w: 56, h: 56 }, { x: 332, y: 109, w: 172, h: 126 })).toBe(
      'translate(305px, -241px) scale(2.250)'
    )
    expect(travelTo({ x: 0, y: 0, w: 0, h: 0 }, { x: 1, y: 1, w: 10, h: 10 })).toBeNull()
  })

  it('is taken once, by the page drawn next, and not long after its press', () => {
    const c: Carried = { kind: 'player', from: null, ghost: null, at: 1000 }
    setCarried(c)
    expect(takeCarried(1100)).toBe(c)
    expect(takeCarried(1100)).toBeNull()
    setCarried(c)
    expect(takeCarried(3000)).toBeNull()
  })

  const hero = (): { band: HTMLElement; picture: HTMLElement } => {
    const band = document.createElement('header')
    band.innerHTML = '<div data-picture="portrait"><img alt=""></div>'
    document.body.appendChild(band)
    return { band, picture: band.querySelector('[data-picture]') as HTMLElement }
  }

  it('settles the picture in place where nothing was pressed with a picture, and only on a live visit', () => {
    const { band, picture } = hero()
    heroArrival(band, false, null)
    expect(picture.className).toBe('')
    heroArrival(band, true, { kind: 'player', from: null, ghost: null, at: 0 })
    expect(picture.classList.contains('m-settle')).toBe(true)
    expect(document.querySelector('[data-carry-ghost]')).toBeNull()
  })

  it('sends a copy of the pressed picture above the page, and hands over to the hero picture', () => {
    let frame: FrameRequestCallback | null = null
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frame = cb
      return 1
    })
    const { band, picture } = hero()
    picture.getBoundingClientRect = () =>
      ({ left: 332, top: 109, width: 172, height: 126 }) as DOMRect
    const ghost = document.createElement('span')
    heroArrival(band, true, {
      kind: 'player',
      from: { x: 50, y: 350, w: 56, h: 56 },
      ghost,
      at: 0
    })
    // Hidden from the first paint; the copy is laid on in the frame before it.
    expect(picture.classList.contains('m-under')).toBe(true)
    act(() => (frame as unknown as FrameRequestCallback)(0))
    expect(ghost.isConnected).toBe(true)
    expect(ghost.style.position).toBe('fixed')
    expect(ghost.style.getPropertyValue('--m-to')).toBe('translate(305px, -241px) scale(2.250)')
    expect(ghost.classList.contains('m-ghost')).toBe(true)
    // Landed, with the hero's image loaded (an empty src counts as complete in jsdom).
    ghost.dispatchEvent(new Event('animationend'))
    expect(picture.classList.contains('m-under')).toBe(false)
    expect(picture.classList.contains('m-arrive')).toBe(true)
    expect(ghost.classList.contains('m-ghost-out')).toBe(true)
    ghost.dispatchEvent(new Event('animationend'))
    expect(ghost.isConnected).toBe(false)
  })
})

describe('a change of the motion level', () => {
  it('settles what is on screen, so the page under Settings does not play again', () => {
    document.body.innerHTML =
      '<span class="m-roll"></span><span class="m-grow"></span><span class="x"></span>'
    settleShown()
    expect(document.querySelectorAll('.m-settled')).toHaveLength(2)
  })
})

describe('a claim (the manager’s review)', () => {
  it('is refused after a key, even on a page opened by the pointer, and the refusal stays for the visit', () => {
    setLastInput('key')
    expect(claimReveal(visit(5), 'chart', 0)).toBeNull()
    // A pointer press later in the visit, and data arriving (another element drawn), re-open nothing.
    setLastInput('pointer')
    expect(claimReveal(visit(5), 'chart', 10)).toBeNull()
    expect(claimReveal(visit(5), 'chart', 20, 'late')).toBeNull()
    // The next visit decides afresh.
    expect(claimReveal(visit(6), 'chart', 30)).toEqual({ place: 0, since: 0 })
  })

  it('is refused at Off, and stays refused when the level is then Full', () => {
    document.documentElement.dataset.motion = 'off'
    expect(claimReveal(visit(6), 'bars', 0)).toBeNull()
    document.documentElement.dataset.motion = 'full'
    expect(claimReveal(visit(6), 'bars', 10)).toBeNull()
    expect(claimReveal(visit(6), 'bars', 20, 'mounted later')).toBeNull()
  })

  it('a surface first claimed after a pointer press later in the visit moves, once', () => {
    setLastInput('pointer')
    expect(claimReveal(visit(7), 'bars', 0)).not.toBeNull()
    // A tab first opened by a pointer press long after the page opened.
    expect(claimReveal(visit(7), 'tab', 5000, 't')).toEqual({ place: 0, since: 0 })
    expect(claimReveal(visit(7), 'tab', 5100, 't')).toEqual({ place: 0, since: 0 })
    // Opened again later in the visit, once its window has closed: still.
    expect(claimReveal(visit(7), 'tab', 5000 + REVEAL_OPEN_MS + 1, 'u')).toBeNull()
  })

  it("Explore's panels are surfaces of their own: one opened by a key stays still, another by the pointer moves", () => {
    // Explore's tabs share one page key, so one visit: Chart (the scatter), Compare by Enter, Trends.
    setLastInput('pointer')
    expect(claimReveal(visit(8), 'scatter', 0, 'scatter')).not.toBeNull()
    setLastInput('key')
    expect(claimReveal(visit(8), 'compare', 100, 'compare')).toBeNull()
    setLastInput('pointer')
    // Chart again, past its window, and Compare again: still.
    expect(claimReveal(visit(8), 'scatter', 2000, 'scatter again')).toBeNull()
    expect(claimReveal(visit(8), 'compare', 2100, 'compare again')).toBeNull()
    // Trends, first opened now by the pointer: decided now, it moves.
    expect(claimReveal(visit(8), 'trend', 2200, 'trend')).toEqual({ place: 0, since: 0 })
  })

  it("a player's or a team's page grows its bars once: a tab opened later grows none", () => {
    setLastInput('pointer')
    expect(claimReveal(visit(15), 'bars', 0, 'overview')).not.toBeNull()
    expect(claimReveal(visit(15), 'bars', 3000, 'another tab')).toBeNull()
  })

  it('keeps the current visit’s decisions whatever is drawn, and drops them at the next visit', () => {
    setLastInput('pointer')
    const first = claimReveal(visit(9), 'bars', 0, 'e0')
    for (let i = 1; i < 500; i++) claimReveal(visit(9), 'bars', 1, `e${i}`)
    expect(claimReveal(visit(9), 'bars', 2, 'e0')).toEqual(first)
    // An older visit decides nothing once a newer one has claimed.
    expect(claimReveal(visit(10), 'bars', 3)).toEqual({ place: 0, since: 0 })
    expect(claimReveal(visit(9), 'bars', 4, 'e0')).toBeNull()
  })

  it('keeps nothing per element once a surface’s window has closed', () => {
    setLastInput('pointer')
    expect(claimReveal(visit(11), 'bars', 0, 'a')).toEqual({ place: 0, since: 0 })
    expect(claimReveal(visit(11), 'bars', REVEAL_OPEN_MS + 1, 'b')).toBeNull()
    expect(claimReveal(visit(11), 'bars', REVEAL_OPEN_MS + 2, 'a')).toBeNull()
  })

  it('is the same however many times an element renders', () => {
    const a = claimReveal(visit(12), 'bars', 0, 'a')
    expect(claimReveal(visit(12), 'bars', 5, 'a')).toEqual(a)
    expect(claimReveal(visit(12), 'bars', 5, 'b')).toEqual({ place: 1, since: 5 })
    expect(claimReveal(visit(12), 'bars', 6, 'b')).toEqual({ place: 1, since: 5 })
  })
})

describe('one opening, one visit', () => {
  it('a pending subject becoming known is the same opening; another subject is not', () => {
    expect(sameOpening('nba|player|?||', 'nba|player|201939||')).toBe(true)
    expect(sameOpening('nba|player|201939||', 'nba|player|1629029||')).toBe(false)
    expect(sameOpening('nba|player|?||', 'nba|team||?|')).toBe(false)
  })

  it('a picture fades from the opening until the first reveal window closes, then at once', () => {
    setLastInput('pointer')
    const v = { ...visit(8), at: 1000 }
    // Still loading: nothing decided yet.
    expect(arrivingFades(v, 2500)).toBe(true)
    // The page's first surface reveals at 3000; its window closes 800 ms later.
    claimReveal(v, 'bars', 3000)
    expect(arrivingFades(v, 3000 + REVEAL_OPEN_MS)).toBe(true)
    expect(arrivingFades(v, 3000 + REVEAL_OPEN_MS + 1)).toBe(false)
    // A surface first claimed later does not open it again.
    claimReveal(v, 'tab', 9000)
    expect(arrivingFades(v, 9001)).toBe(false)
  })

  it('a picture on a page whose reads never come fades only for a while; on a still page, never', () => {
    setLastInput('pointer')
    const v = { ...visit(9), at: 1000 }
    expect(arrivingFades(v, 5000)).toBe(true)
    expect(arrivingFades(v, 5001)).toBe(false)
    setLastInput('key')
    const w = { ...visit(10), at: 6000 }
    claimReveal(w, 'bars', 6100)
    setLastInput('pointer')
    expect(arrivingFades(w, 6200)).toBe(false)
  })

  it('a picture fades only by the pointer, on a live visit, not at Off', () => {
    setLastInput('pointer')
    const v = { ...visit(11), at: 1000 }
    expect(arrivingFades({ ...v, live: false }, 1001)).toBe(false)
    setLastInput('key')
    expect(arrivingFades(v, 1001)).toBe(false)
    setLastInput('pointer')
    document.documentElement.dataset.motion = 'off'
    expect(arrivingFades(v, 1001)).toBe(false)
  })
})

describe('after a change of level', () => {
  it('a class played on a kept element is taken off by a timer from its first frame, with what settled it', () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame']
    })
    try {
      const el = document.createElement('div')
      el.className = 'm-settled'
      playOnce(el, 'm-settle', 300)
      expect(el.className).toBe('m-settle')
      // The time counts from the first frame, not from the call.
      vi.advanceTimersByTime(300)
      expect(el.className).toBe('m-settle')
      vi.advanceTimersByTime(20)
      expect(el.className).toBe('')
    } finally {
      vi.useRealTimers()
    }
  })

  it('a play is cancelled, and a class still on is put back a frame later', () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame']
    })
    try {
      const el = document.createElement('div')
      const cancel = playOnce(el, 'm-settle', 300)
      cancel()
      expect(el.className).toBe('')
      el.className = 'm-settle'
      playOnce(el, 'm-settle', 300)
      expect(el.className).toBe('')
      vi.advanceTimersByTime(20)
      expect(el.className).toBe('m-settle')
      vi.advanceTimersByTime(340)
      expect(el.className).toBe('')
    } finally {
      vi.useRealTimers()
    }
  })

  it('the next page’s elements move: what was settled stays with the old page', () => {
    // The same bar components from one page to the next: only the reveal's key makes them new.
    render(<Pages keep />)
    const old = screen.getAllByTestId(/^bar/)
    document.documentElement.dataset.motion = 'off'
    settleShown()
    expect(old.every((b) => b.classList.contains('m-settled'))).toBe(true)
    document.documentElement.dataset.motion = 'full'
    setLastInput('pointer')
    fireEvent.click(screen.getByText('page'))
    const next = screen.getAllByTestId(/^bar/)
    expect(next.some((b) => old.includes(b))).toBe(false)
    expect(next.map((b) => b.className)).toEqual(['m-grow', 'm-grow', 'm-grow'])
    expect(places()).toEqual(['0', '1', '2'])
  })

  it('the hero arrives at Off as it is: no class, nothing waiting', () => {
    document.documentElement.dataset.motion = 'off'
    const band = document.createElement('header')
    band.innerHTML = '<div data-picture="portrait"></div>'
    heroArrival(band, true, null)
    expect((band.firstChild as HTMLElement).className).toBe('')
  })
})

describe('a rolling figure, drawn', () => {
  it('is split into characters while it rolls, read once, and plain text after', () => {
    vi.useFakeTimers()
    try {
      setLastInput('pointer')
      const { container, rerender } = render(
        <VisitProvider value={visit(9)}>
          <RollingFigure value="—" />
        </VisitProvider>
      )
      rerender(
        <VisitProvider value={visit(9)}>
          <RollingFigure value="34-10" />
        </VisitProvider>
      )
      expect(container.querySelectorAll('.m-roll')).toHaveLength(5)
      expect(container.querySelector('.sr-only')?.textContent).toBe('34-10')
      // The timer is armed a millisecond past the roll's end, so it never finds time left.
      act(() => vi.advanceTimersByTime(rollMs('34-10') + 1))
      expect(container.querySelector('.m-roll')).toBeNull()
      expect(container.textContent).toBe('34-10')
    } finally {
      vi.useRealTimers()
    }
  })

  const figure = (v: Visit, value: string): React.JSX.Element => (
    <VisitProvider value={v}>
      <RollingFigure value={value} />
    </VisitProvider>
  )

  it('first drawn at Off, does not roll when the level is then Full, whatever it shows next', () => {
    document.documentElement.dataset.motion = 'off'
    setLastInput('pointer')
    const { container, rerender } = render(figure(visit(11), '28.6'))
    document.documentElement.dataset.motion = 'full'
    rerender(figure(visit(11), '28.6'))
    expect(container.querySelector('.m-roll')).toBeNull()
    rerender(figure(visit(11), '28.7'))
    expect(container.querySelector('.m-roll')).toBeNull()
  })

  it('does not roll after a key pressed while its page loads, nor after a pointer press then', () => {
    setLastInput('pointer')
    const { container, rerender } = render(figure(visit(12), '—'))
    rerender(figure(visit(12), '—'))
    // A key pressed while the page loads, then its figure arrives.
    setLastInput('key')
    rerender(figure(visit(12), '34-10'))
    expect(container.querySelector('.m-roll')).toBeNull()
    setLastInput('pointer')
    rerender(figure(visit(12), '35-10'))
    expect(container.querySelector('.m-roll')).toBeNull()
  })

  it('rolls once in a visit: a figure changed later (a new scope) is drawn at once', () => {
    vi.useFakeTimers()
    try {
      setLastInput('pointer')
      const { container, rerender } = render(figure(visit(13), '34-10'))
      expect(container.querySelectorAll('.m-roll')).toHaveLength(5)
      act(() => vi.advanceTimersByTime(rollMs('34-10')))
      rerender(figure(visit(13), '20-5'))
      expect(container.querySelector('.m-roll')).toBeNull()
      // The next page opened by the pointer rolls again.
      rerender(figure(visit(14), '20-5'))
      expect(container.querySelectorAll('.m-roll')).toHaveLength(4)
    } finally {
      vi.useRealTimers()
    }
  })

  it('an interrupted roll is not played again: whether it rolls follows from the claim’s time', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
    try {
      setLastInput('pointer')
      const { container, rerender } = render(figure(visit(16), '34-10'))
      expect(container.querySelectorAll('.m-roll')).toHaveLength(5)
      // Changed mid-roll (its timer cleared), then back to the claimed figure.
      act(() => vi.advanceTimersByTime(100))
      rerender(figure(visit(16), '20-5'))
      expect(container.querySelector('.m-roll')).toBeNull()
      rerender(figure(visit(16), '34-10'))
      // Still within the roll's time: it goes on where it had got to, not from the start.
      const first = container.querySelector<HTMLElement>('.m-roll')
      expect(first?.style.getPropertyValue('--m-delay')).toBe('-100ms')
      rerender(figure(visit(16), '20-5'))
      act(() => vi.advanceTimersByTime(rollMs('34-10')))
      rerender(figure(visit(16), '34-10'))
      expect(container.querySelector('.m-roll')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('is plain text at Off', () => {
    document.documentElement.dataset.motion = 'off'
    setLastInput('pointer')
    const { container, rerender } = render(
      <VisitProvider value={visit(10)}>
        <RollingFigure value="—" />
      </VisitProvider>
    )
    rerender(
      <VisitProvider value={visit(10)}>
        <RollingFigure value="28.6" />
      </VisitProvider>
    )
    expect(container.textContent).toBe('28.6')
  })
})

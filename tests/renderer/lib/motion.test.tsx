// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import {
  MotionVisits,
  REVEAL_OPEN_MS,
  claimReveal,
  forgetMotion,
  growDelay,
  heroArrival,
  lastInput,
  motionLevel,
  noteReturn,
  setCarried,
  setLastInput,
  settleShown,
  starPops,
  takeCarried,
  travelTo,
  trayRises,
  useReveal,
  type Carried,
  type Visit
} from '@/lib/motion'
import { nextRoll } from '@/lib/rolling'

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
  const { place } = useReveal('bars')
  return <span data-testid={`bar${i}`} data-place={place === null ? 'none' : String(place)} />
}
function Pages(): React.JSX.Element {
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
        <Bars key={page} n={n} />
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

describe('rolling figures', () => {
  const first = nextRoll(null, { visit: 1, live: true, scope: 's', value: '—', byKey: false })

  it('roll the first figure of a page opened by the pointer, once; a dash never rolls', () => {
    expect(first.rolled).toBeNull()
    const a = nextRoll(first, { visit: 1, live: true, scope: 's', value: '28.6', byKey: false })
    expect([a.rolled, a.roll]).toEqual(['28.6', 1])
    // A later read of the same page is drawn at once.
    const b = nextRoll(a, { visit: 1, live: true, scope: 's', value: '28.7', byKey: false })
    expect([b.rolled, b.roll]).toEqual([null, 1])
  })

  it('roll on a new scope by the pointer, not by a key, nor on a page reached by a key', () => {
    const a = nextRoll(first, { visit: 1, live: true, scope: 's', value: '28.6', byKey: false })
    const byPointer = nextRoll(a, { visit: 1, live: true, scope: 't', value: '30.1', byKey: false })
    expect([byPointer.rolled, byPointer.roll]).toEqual(['30.1', 2])
    const byKey = nextRoll(a, { visit: 1, live: true, scope: 't', value: '30.1', byKey: true })
    expect(byKey.roll).toBe(1)
    const keyed = nextRoll(a, { visit: 2, live: false, scope: 's', value: '12.0', byKey: true })
    expect(keyed.roll).toBe(1)
  })

  it('do not roll again when a page reached by a key shows the figure that rolled before', () => {
    const a = nextRoll(first, { visit: 1, live: true, scope: 's', value: '27.7', byKey: false })
    // J to another player, then K back to the first: the same figure, drawn at once.
    const j = nextRoll(a, { visit: 2, live: false, scope: 's', value: '31.0', byKey: true })
    const k = nextRoll(j, { visit: 3, live: false, scope: 's', value: '27.7', byKey: true })
    expect(k.rolled).toBeNull()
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

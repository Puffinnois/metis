// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import {
  linkData,
  linkRest,
  onLinkRest,
  parseLinkData,
  REST_MS,
  useLinkRest,
  type LinkRest,
  type LinkTarget
} from '@/lib/linkRest'

const luka: LinkTarget = { kind: 'player', id: '3945274', league: 'nba' }

function Link({ target }: { target: LinkTarget | null }): React.JSX.Element {
  return (
    <button type="button" {...useLinkRest(target)}>
      Luka Dončić
    </button>
  )
}

let heard: LinkRest[] = []
let stop = (): void => {}
beforeEach(() => {
  vi.useFakeTimers()
  heard = []
  stop = onLinkRest((r) => heard.push(r))
})
afterEach(() => {
  stop()
  cleanup()
  vi.useRealTimers()
})

const move = (el: HTMLElement, by = 3, pointerType = 'mouse', clientX = 0): void => {
  fireEvent.pointerMove(el, { movementX: by, movementY: 0, pointerType, clientX })
}

describe('the pointer resting on a link (T1909)', () => {
  it('rests after REST_MS of the reader’s own move onto it, once, and says when it leaves', () => {
    render(<Link target={luka} />)
    const link = screen.getByRole('button')
    move(link)
    vi.advanceTimersByTime(REST_MS - 1)
    expect(heard).toEqual([])
    move(link)
    vi.advanceTimersByTime(1)
    expect(heard).toEqual([{ phase: 'rest', target: luka, element: link }])
    move(link)
    vi.advanceTimersByTime(REST_MS * 2)
    expect(heard).toHaveLength(1)
    fireEvent.pointerLeave(link)
    expect(heard.map((r) => r.phase)).toEqual(['rest', 'leave'])
  })

  it('does nothing on a pass over, a press, a touch, or rows scrolled under a still pointer', () => {
    render(<Link target={luka} />)
    const link = screen.getByRole('button')
    move(link)
    vi.advanceTimersByTime(REST_MS - 10)
    fireEvent.pointerLeave(link)
    vi.advanceTimersByTime(REST_MS)
    move(link)
    fireEvent.pointerDown(link)
    vi.advanceTimersByTime(REST_MS)
    move(link, 3, 'touch')
    vi.advanceTimersByTime(REST_MS)
    // The browser's own move after a scroll carries no movement.
    move(link, 0)
    vi.advanceTimersByTime(REST_MS)
    expect(heard).toEqual([])
  })

  it('never rests from the keyboard: focus and keys alone', () => {
    render(<Link target={luka} />)
    const link = screen.getByRole('button')
    link.focus()
    for (const key of ['j', 'k', 'ArrowDown', 'ArrowUp']) fireEvent.keyDown(link, { key })
    vi.advanceTimersByTime(REST_MS * 3)
    expect(heard).toEqual([])
  })

  it('a link with nothing to open does nothing; one whose target changes leaves its old rest', () => {
    const { rerender } = render(<Link target={null} />)
    const link = screen.getByRole('button')
    move(link)
    vi.advanceTimersByTime(REST_MS)
    expect(heard).toEqual([])
    rerender(<Link target={luka} />)
    move(link)
    vi.advanceTimersByTime(REST_MS)
    const other = { ...luka, id: '1966' }
    rerender(<Link target={other} />)
    expect(heard.map((r) => [r.phase, r.target.id])).toEqual([
      ['rest', luka.id],
      ['leave', luka.id]
    ])
  })

  it('leaves when the link is removed under a still pointer, from a hook or from a loop', async () => {
    function Rows({ ids }: { ids: string[] }): React.JSX.Element {
      return (
        <ul>
          {ids.map((id) => (
            <li key={id}>
              <button type="button" {...linkRest({ ...luka, id })}>
                {id}
              </button>
            </li>
          ))}
        </ul>
      )
    }
    const { rerender } = render(<Rows ids={['a', 'b']} />)
    const a = screen.getByRole('button', { name: 'a' })
    move(a)
    vi.advanceTimersByTime(REST_MS)
    // A re-sort or a virtual list drops the row; the pointer has not moved.
    rerender(<Rows ids={['b']} />)
    await vi.waitFor(() => expect(heard.map((r) => r.phase)).toEqual(['rest', 'leave']))
    expect(heard[1].element).toBe(a)
    cleanup()
    heard = []
    const { unmount } = render(<Link target={luka} />)
    move(screen.getByRole('button'))
    vi.advanceTimersByTime(REST_MS)
    unmount()
    expect(heard.map((r) => r.phase)).toEqual(['rest', 'leave'])
  })

  it('marks the link with its target, in a form read back', () => {
    render(<Link target={luka} />)
    expect(screen.getByRole('button').getAttribute('data-link')).toBe('player:3945274:nba')
    expect(parseLinkData(linkData(luka))).toEqual(luka)
    expect(parseLinkData('game:401:wnba')).toEqual({ kind: 'game', id: '401', league: 'wnba' })
    for (const bad of [null, '', 'player:1', 'coach:1:nba', 'player::nba', 'a:b:c:d'])
      expect(parseLinkData(bad)).toBeNull()
    cleanup()
    render(<Link target={null} />)
    expect(screen.getByRole('button').hasAttribute('data-link')).toBe(false)
  })
})

describe('a rest is the pointer held still (review of PR 191)', () => {
  it('never rests while the pointer keeps moving across a link, and rests once it stops', () => {
    render(<Link target={luka} />)
    const link = screen.getByRole('button')
    for (let x = 0; x <= 100; x += 10) {
      move(link, 10, 'mouse', x)
      vi.advanceTimersByTime(REST_MS - 50)
    }
    expect(heard).toEqual([])
    // A drift of a pixel or two is still.
    move(link, 2, 'mouse', 102)
    vi.advanceTimersByTime(REST_MS)
    expect(heard.map((r) => r.phase)).toEqual(['rest'])
  })

  it('leaves only its own rest when a component unmounts: the same player in two boards', () => {
    function Two({ both }: { both: boolean }): React.JSX.Element {
      return (
        <>
          <Link target={luka} />
          {both && <Link target={luka} />}
        </>
      )
    }
    const { rerender } = render(<Two both />)
    const [first] = screen.getAllByRole('button')
    move(first)
    vi.advanceTimersByTime(REST_MS)
    expect(heard).toHaveLength(1)
    // The second board's row goes; the first is still rested on.
    rerender(<Two both={false} />)
    expect(heard.map((r) => r.phase)).toEqual(['rest'])
    fireEvent.pointerLeave(first)
    expect(heard.map((r) => r.phase)).toEqual(['rest', 'leave'])
  })

  it('leaves at once when a row drawn in a loop is given another target', async () => {
    const doncic = { ...luka }
    const tatum: LinkTarget = { kind: 'player', id: '4065648', league: 'nba' }
    function Row({ target }: { target: LinkTarget }): React.JSX.Element {
      return (
        <button type="button" {...linkRest(target)}>
          row
        </button>
      )
    }
    const { rerender } = render(<Row target={doncic} />)
    const row = screen.getByRole('button')
    move(row)
    vi.advanceTimersByTime(REST_MS)
    rerender(<Row target={tatum} />)
    // The observer's notice comes as a microtask.
    await vi.advanceTimersByTimeAsync(0)
    expect(heard.map((r) => [r.phase, r.target.id])).toEqual([
      ['rest', doncic.id],
      ['leave', doncic.id]
    ])
  })

  it('reads back an id that holds a colon', () => {
    const odd: LinkTarget = { kind: 'game', id: '2026:401', league: 'wnba' }
    expect(parseLinkData(linkData(odd))).toEqual(odd)
    expect(parseLinkData('player:only')).toBeNull()
  })
})

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { carriedFrom, carries, carryInto } from '@/lib/carry'
import { forgetMotion, setLastInput, takeCarried } from '@/lib/motion'

beforeEach(() => {
  forgetMotion()
  document.documentElement.dataset.motion = 'full'
})
afterEach(() => {
  document.body.innerHTML = ''
  delete document.documentElement.dataset.motion
})

const shown = (el: Element, left = 10, top = 20): void => {
  el.getBoundingClientRect = () =>
    ({ left, top, width: 56, height: 56, right: left + 56, bottom: top + 56 }) as DOMRect
}

describe('what a press carries', () => {
  it("a home card's own picture, without the badge laid on it", () => {
    document.body.innerHTML = `<button data-link="player:nba:1"><span data-picture="player"><span class="disc"></span><span class="badge"></span></span>Luka</button>`
    const card = document.querySelector('button') as HTMLElement
    shown(card.querySelector('[data-picture]') as Element)
    const c = carriedFrom(card)
    expect(c?.kind).toBe('player')
    expect(c?.from).toEqual({ x: 10, y: 20, w: 56, h: 56 })
    expect(c?.ghost?.querySelector('.disc')).not.toBeNull()
    expect(c?.ghost?.querySelector('.badge')).toBeNull()
  })

  it("a name's row picture of the same kind: a player's row with only a team logo carries none", () => {
    document.body.innerHTML = `<div role="row"><span data-picture="team"></span><a data-link="player:nba:1" href="#">Luka</a></div>`
    const name = document.querySelector('a') as HTMLElement
    shown(document.querySelector('[data-picture]') as Element)
    expect(carriedFrom(name)).toEqual({ kind: 'player', from: null, ghost: null })
  })

  it('a team row its logo; a picture out of the window, nothing', () => {
    document.body.innerHTML = `<div role="row"><span data-picture="team"></span><a data-link="team:nba:9" href="#">Spurs</a></div>`
    const name = document.querySelector('a') as HTMLElement
    const logo = document.querySelector('[data-picture]') as Element
    shown(logo)
    expect(carriedFrom(name)?.from).toEqual({ x: 10, y: 20, w: 56, h: 56 })
    shown(logo, 10, -400)
    expect(carriedFrom(name)?.from).toBeNull()
  })

  it('the page opened says the kind: a player row whose team link comes first carries the headshot', () => {
    document.body.innerHTML = `<div role="row"><span data-picture="team"></span><span data-picture="player"></span><a data-link="team:nba:9" href="#">SAS</a><a data-link="player:nba:1" href="#">Wemby</a></div>`
    const row = document.querySelector('[role="row"]') as HTMLElement
    shown(document.querySelector('[data-picture="player"]') as Element, 30, 40)
    shown(document.querySelector('[data-picture="team"]') as Element)
    expect(carriedFrom(row, 'player')?.from).toEqual({ x: 30, y: 40, w: 56, h: 56 })
    expect(carriedFrom(row)?.kind).toBe('team')
  })

  it('a game, or a press on nothing named, carries nothing', () => {
    document.body.innerHTML = `<a data-link="game:nba:7" href="#">Game</a><button>Sort</button>`
    expect(carriedFrom(document.querySelector('a'))).toBeNull()
    expect(carriedFrom(document.querySelector('button'))).toBeNull()
    expect(carriedFrom(null)).toBeNull()
  })
})

describe('when a change of page carries', () => {
  it('from the pointer, at Full, into another screen; never by a key, at Reduced or Off, within a screen', () => {
    setLastInput('pointer')
    expect(carries(true)).toBe(true)
    expect(carries(false)).toBe(false)
    document.documentElement.dataset.motion = 'reduced'
    expect(carries(true)).toBe(false)
    document.documentElement.dataset.motion = 'off'
    expect(carries(true)).toBe(false)
    document.documentElement.dataset.motion = 'full'
    setLastInput('key')
    expect(carries(true)).toBe(false)
  })

  it('runs the change as before, with a carry only for a pointer press', () => {
    const update = vi.fn()
    setLastInput('key')
    carryInto(true, update)
    expect(update).toHaveBeenCalledTimes(1)
    expect(takeCarried()).toBeNull()
  })
})

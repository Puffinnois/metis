// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { LeagueMark } from '@/components/pictures/LeagueMark'
import { PlayerHeadshot } from '@/components/pictures/PlayerHeadshot'
import { TeamLogo } from '@/components/pictures/TeamLogo'
import { PictureOver } from '@/components/pictures/Picture'
import {
  REVEAL_OPEN_MS,
  VisitProvider,
  claimReveal,
  forgetMotion,
  setLastInput,
  type Visit
} from '@/lib/motion'
import { PicturesContext } from '@/lib/picturesState'
import type { PicturesState } from '@shared/pictures'

afterEach(cleanup)

const ON: PicturesState = { on: true, available: true }
const OFF: PicturesState = { on: false, available: true }

function withPictures(state: PicturesState, ui: React.ReactNode): ReturnType<typeof render> {
  return render(<PicturesContext.Provider value={state}>{ui}</PicturesContext.Provider>)
}

describe('a team’s logo (D57)', () => {
  it('asks the app’s protocol for the logo, the monogram showing until it loads', () => {
    const { container } = withPictures(
      ON,
      <TeamLogo
        league="nba"
        teamId="1610612760"
        name="Oklahoma City Thunder"
        code="OKC"
        size={24}
      />
    )
    const img = container.querySelector('img') as HTMLImageElement
    expect(img.getAttribute('src')).toBe('metis-image://team/nba/1610612760?s=s')
    expect(container.querySelector('[data-picture-fallback="monogram"]')?.textContent).toBe('OKC')
    fireEvent.load(img)
    expect(container.querySelector('[data-picture-fallback]')).toBeNull()
  })

  it('keeps the monogram when the logo fails: a 404, a refusal, a broken file', () => {
    const { container } = withPictures(
      ON,
      <TeamLogo
        league="nba"
        teamId="1"
        name="Seattle SuperSonics"
        code="SEA"
        size={46}
        color="00653a"
      />
    )
    fireEvent.error(container.querySelector('img') as HTMLImageElement)
    expect(container.querySelector('img')).toBeNull()
    const mono = container.querySelector('[data-picture-fallback="monogram"]') as HTMLElement
    expect(mono.textContent).toBe('SEA')
    // In the team's colour, with text that reads on it.
    expect(mono.style.background).toBe('rgb(0, 101, 58)')
    expect(mono.style.color).toBe('rgb(255, 255, 255)')
  })

  it('asks for nothing with pictures off, or with no team', () => {
    const off = withPictures(
      OFF,
      <TeamLogo league="nba" teamId="1" name="A" code="AAA" size={24} />
    )
    expect(off.container.querySelector('img')).toBeNull()
    cleanup()
    const none = withPictures(
      ON,
      <TeamLogo league="nba" teamId={null} name="A" code="AAA" size={24} />
    )
    expect(none.container.querySelector('img')).toBeNull()
    expect(none.container.querySelector('[data-picture-fallback]')).not.toBeNull()
  })

  it('sits on a white disc ringed in the alternate colour when tiled, and is neutral without colours', () => {
    const { container } = withPictures(
      ON,
      <TeamLogo league="nba" teamId="1" name="A" code="AAA" size={88} alternate="#ef3b24" tile />
    )
    const img = container.querySelector('img') as HTMLImageElement
    // 88 px on a 1x screen: the logo is 65 px on the disc, the page's size.
    expect(img.getAttribute('src')).toBe('metis-image://team/nba/1?s=m')
    expect(img.className).toContain('bg-white')
    expect(img.style.boxShadow).toContain('#ef3b24')
    const mono = container.querySelector('[data-picture-fallback]') as HTMLElement
    expect(mono.className).toContain('bg-panel-2')
  })
})

describe('a player’s headshot (D57)', () => {
  it('asks for the headshot, the initials showing until it loads or when it fails', () => {
    const { container } = withPictures(
      ON,
      <PlayerHeadshot league="wnba" playerId="1628932" name="Caitlin Clark" size={48} />
    )
    const img = container.querySelector('img') as HTMLImageElement
    expect(img.getAttribute('src')).toBe('metis-image://player/wnba/1628932?s=s')
    expect(container.querySelector('[data-picture-fallback="initials"]')?.textContent).toBe('CC')
    fireEvent.error(img)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-picture-fallback="initials"]')?.textContent).toBe('CC')
  })

  it('draws the initials alone with pictures off', () => {
    const { container } = withPictures(
      OFF,
      <PlayerHeadshot league="nba" playerId="2544" name="LeBron James" size={24} color="552583" />
    )
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('[data-picture-fallback="initials"]')?.textContent).toBe('LJ')
  })
})

describe('a league’s mark', () => {
  it('shows the league’s name until the mark loads, and keeps it when it fails', () => {
    const { container, getByText } = withPictures(
      ON,
      <LeagueMark league="nba" name="NBA" size={28} />
    )
    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      'metis-image://league/nba/?s=s'
    )
    fireEvent.error(container.querySelector('img') as HTMLImageElement)
    expect(getByText('NBA')).toBeTruthy()
  })
})

describe('a league’s mark beside its name', () => {
  it('draws nothing, taking no room, when the caller says so and there is no picture', () => {
    const { container } = withPictures(
      OFF,
      <LeagueMark league="wnba" name="WNBA" size={20} fallback={null} />
    )
    const mark = container.querySelector('[data-picture="league"]') as HTMLElement
    expect(mark.textContent).toBe('')
    expect(mark.style.minWidth).toBe('')
    expect(container.querySelector('img')).toBeNull()
  })

  it('draws the caller’s monogram in place of the name', () => {
    const { container } = withPictures(
      OFF,
      <LeagueMark league="nba" name="NBA" size={26} fallback={<span>N</span>} />
    )
    expect(container.textContent).toBe('N')
  })
})

describe('a picture arriving (T1908)', () => {
  beforeEach(() => {
    forgetMotion()
    setLastInput('pointer')
  })
  const visitOf = (live: boolean): Visit => ({ id: 1, key: 'page', live, at: performance.now() })
  const draw = (live: boolean, v: Visit = visitOf(live)): HTMLImageElement => {
    const { container } = render(
      <VisitProvider value={v}>
        <PictureOver src="metis-image://x" fallback={<span>AB</span>} />
      </VisitProvider>
    )
    return container.querySelector('img') as HTMLImageElement
  }

  it('fades in on a page opened by the pointer', () => {
    const img = draw(true)
    fireEvent.load(img)
    expect(img.className).toContain('transition-opacity')
  })

  it('replaces the fallback at once when it arrives after the page’s first reveal is over', () => {
    const v = visitOf(true)
    // The page's bars revealed a second ago: their window has closed.
    claimReveal(v, 'bars', performance.now() - REVEAL_OPEN_MS - 200)
    const img = draw(true, v)
    fireEvent.load(img)
    expect(img.className).not.toContain('transition-opacity')
    expect(img.className).toContain('opacity-100')
  })

  it('replaces the fallback at once on a page reached by a key', () => {
    const img = draw(false)
    fireEvent.load(img)
    expect(img.className).not.toContain('transition-opacity')
    expect(img.className).toContain('opacity-100')
  })

  it('never fades an image already loaded when it is drawn, however the page was reached', () => {
    const complete = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'complete')
    const width = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'naturalWidth')
    Object.defineProperty(HTMLImageElement.prototype, 'complete', {
      configurable: true,
      get: () => true
    })
    Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', {
      configurable: true,
      get: () => 64
    })
    try {
      // A page opened by the pointer, still in its opening, where an image arriving would fade.
      const img = draw(true)
      expect(img.className).toContain('opacity-100')
      expect(img.className).not.toContain('transition-opacity')
      // Its load event, when it comes, fades nothing either.
      fireEvent.load(img)
      expect(img.className).not.toContain('transition-opacity')
    } finally {
      if (complete) Object.defineProperty(HTMLImageElement.prototype, 'complete', complete)
      if (width) Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', width)
    }
  })
})

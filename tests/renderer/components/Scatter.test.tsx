// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { Scatter } from '@/components/stats/Scatter'
import { AppearanceContext } from '@/lib/appearance'
import { contrast, hexLab } from '@/lib/teamTheme'
import { TEAM_COLOUR, type ChartDot } from '@/lib/stats/chart'

// jsdom resolves no CSS variable, so the page's grounds are given: a white page.
const WHITE = hexLab('ffffff')
vi.mock('@/lib/pageGrounds', async (real) => ({
  ...(await real<typeof import('@/lib/pageGrounds')>()),
  usePageGrounds: () => [WHITE, WHITE, WHITE]
}))

const dot = (id: string, teamFill: string | null): ChartDot => ({
  id,
  name: id,
  team: id,
  position: null,
  x: 1,
  y: 1,
  qualified: true,
  values: {},
  percentiles: {},
  category: null,
  teamFill,
  matched: false,
  pick: -1,
  games: 10,
  sample: null
})

const draw = (shine: boolean, dots: ChartDot[]): void => {
  render(
    <AppearanceContext.Provider
      value={{
        stored: { theme: 'light', intensity: null, shine, motion: null, leagueStyles: null },
        system: { dark: false, reducedMotion: false },
        set: () => undefined,
        notSaved: null,
        dismissNotSaved: () => undefined
      }}
    >
      <Scatter
        entity="team"
        dots={dots}
        scales={{ x: () => 100, y: () => 100, xTicks: [], yTicks: [] }}
        mean={{ x: 1, y: 1 }}
        corners={{ tl: '', tr: '', bl: '', br: '' }}
        xLabel="x"
        yLabel="y"
        format={{ x: String, y: String }}
        size={null}
        colour={TEAM_COLOUR}
        card={() => ({ title: '', sub: '', lines: [], sample: '' })}
        onOpen={() => undefined}
        onPick={() => undefined}
        label="Teams"
      />
    </AppearanceContext.Provider>
  )
}

const fillOf = (id: string): SVGCircleElement =>
  document.querySelector<SVGCircleElement>(`[data-dot="${id}"] [data-fill]`)!

afterEach(cleanup)

describe('the scatter’s team dots (T1907)', () => {
  it('fits a team’s colour to 3:1 on the page and draws it opaque, so the 3:1 is what shows', () => {
    // A pale yellow, well under 3:1 on white.
    draw(false, [dot('IND', '#FDBB30'), dot('BOS', '#007A33')])
    const yellow = fillOf('IND')
    const fill = yellow.getAttribute('fill')!
    expect(fill).not.toBe('#FDBB30')
    expect(contrast(hexLab(fill.slice(1)), WHITE)).toBeGreaterThanOrEqual(3)
    expect(yellow.getAttribute('fill-opacity')).toBe('1')
    // A colour already over 3:1 is kept as it is, and opaque too.
    expect(fillOf('BOS').getAttribute('fill')).toBe('#007A33')
    expect(fillOf('BOS').getAttribute('fill-opacity')).toBe('1')
  })

  it('draws the gloss only with Shine on: one circle a dot with it off', () => {
    draw(false, [dot('BOS', '#007A33')])
    expect(document.querySelectorAll('[data-dot="BOS"] circle')).toHaveLength(1)
    cleanup()
    draw(true, [dot('BOS', '#007A33')])
    expect(document.querySelectorAll('[data-dot="BOS"] circle')).toHaveLength(2)
  })
})

import { describe, expect, it } from 'vitest'
import { fitOnGrounds, fitTeamVars } from '@/lib/pageGrounds'
import { contrast, hexLab } from '@/lib/teamTheme'

// A light grey page and a page tinted dark blue, as a league's Immersive style lays them.
const light = [hexLab('f4f4f2'), hexLab('ffffff'), hexLab('ecebe8')]
const dark = [hexLab('121826'), hexLab('1a2233'), hexLab('222b3e')]
const least = (css: string, grounds: typeof light): number =>
  Math.min(...grounds.map((g) => contrast(hexLab(css.slice(1)), g)))

describe('fitOnGrounds', () => {
  it('keeps a colour that already reads at 3:1', () => {
    expect(fitOnGrounds('#002b5c', light, false)).toBe('#002b5c')
  })

  it('darkens a pale gold on a light page until it reaches 3:1', () => {
    const fitted = fitOnGrounds('#fdbb30', light, false)
    expect(fitted).not.toBe('#fdbb30')
    expect(least(fitted, light)).toBeGreaterThanOrEqual(3)
  })

  it('lightens a dark navy on a dark page', () => {
    const fitted = fitOnGrounds('#0c2340', dark, true)
    expect(least(fitted, dark)).toBeGreaterThanOrEqual(3)
  })

  it('leaves anything that is not hex, and does nothing without grounds', () => {
    expect(fitOnGrounds('var(--cobalt)', light, false)).toBe('var(--cobalt)')
    expect(fitOnGrounds('#fdbb30', null, false)).toBe('#fdbb30')
  })
})

describe('fitTeamVars', () => {
  it('fits the marks at 3:1 and the ink at 4.5:1, and keeps the rest', () => {
    const out = fitTeamVars(
      { '--team': '#fdbb30', '--team-ink': '#c99a2e', '--on-team': '#000000' },
      light,
      false
    )
    expect(least(out['--team'], light)).toBeGreaterThanOrEqual(3)
    expect(least(out['--team-ink'], light)).toBeGreaterThanOrEqual(4.5)
    expect(out['--on-team']).toBe('#000000')
  })
})

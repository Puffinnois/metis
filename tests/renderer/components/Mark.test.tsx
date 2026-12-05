// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { FigureMark, GameHighCell } from '@/components/stats/Mark'

afterEach(cleanup)

const one = (v: number): string => v.toFixed(1)
const season = (s: number): string => `${s - 1}-${String(s).slice(2)}`
const said = (el: Element | null): string | undefined =>
  el?.querySelector('.sr-only')?.textContent ?? undefined

describe('a mark’s proof (T1908)', () => {
  it('is in the hover, and said once with the mark: a lead without its words again', () => {
    const lead = { value: 30.4, second: 26.9, secondId: 'b', words: 'Leads the NBA' }
    const { container } = render(
      <FigureMark marks={{ high: null, lead }} format={one} seasonName={season} />
    )
    const chip = container.querySelector('[data-mark="leads"]')
    expect(chip?.getAttribute('title')).toBe('Leads the NBA. Second: 26.9.')
    expect(said(chip)).toBe('. Second: 26.9.')
    expect(chip?.textContent).toBe('▲Leads the NBA. Second: 26.9.')
  })

  it('a season’s career high gives the earlier best and its season', () => {
    const high = { value: 28, before: 26.1, beforeSeason: 2024, of: 3 }
    const { container } = render(
      <FigureMark marks={{ high, lead: null }} format={one} seasonName={season} />
    )
    const chip = container.querySelector('[data-mark="career-high"]')
    expect(said(chip)).toBe('. The best of 4 qualified seasons. Before: 26.1 in 2023-24.')
  })

  it('a game’s career high gives the earlier best and when it was', () => {
    const high = { count: 'pts' as const, value: 52, before: 50, of: 188, beforeDate: '2024-11-13' }
    const { container } = render(<GameHighCell high={high}>52</GameHighCell>)
    expect(said(container.querySelector('[data-mark]'))).toBe(
      '. Career high at the time: above every earlier game of the same season type (188). Before: 50, on Nov 13, 2024.'
    )
  })
})

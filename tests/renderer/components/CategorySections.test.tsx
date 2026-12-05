// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CategorySections } from '@/components/stats/CategorySections'
import type { SectionView, StatLine } from '@/lib/stats/dashboard'
import type { StatsQuery, StatsResult } from '@shared/stats/types'

const answer: { result: StatsResult | null } = { result: null }
vi.mock('@/lib/stats/useStats', () => ({
  useStatsQuery: () => ({ result: answer.result, error: null })
}))

afterEach(cleanup)

const line = (metric: string, value: string, missing: string | null): StatLine => ({
  metric,
  label: metric,
  value,
  percentile: value === '—' ? null : 60,
  rank: value === '—' ? null : '9th',
  missing,
  title: '',
  info: undefined
})

function draw(lines: StatLine[], notes: string[]): void {
  answer.result = {
    grain: 'season',
    columns: [],
    rows: [
      {
        id: 'p',
        name: 'P',
        team: null,
        position: 'F',
        group: {},
        games: 1,
        values: Object.fromEntries(
          lines
            .filter((l) => l.value !== '—')
            .map((l) => [
              l.metric,
              { value: 1, raw: 1, sample: 1, qualified: true, percentile: 60, rank: 9 }
            ])
        )
      }
    ],
    total: 1,
    notes,
    ms: 1
  }
  render(
    <CategorySections
      sections={[{ key: 'key', title: 'Key stats', metrics: lines.map((l) => l.metric) }]}
      subject="p"
      query={(metrics) => ({ entity: 'player', metrics, scope: {} }) as unknown as StatsQuery}
      view={(): SectionView[] => [{ title: '', lines }]}
      note={() => 'Percentiles among qualified forwards.'}
      version="v1"
    />
  )
  const fold = screen.getByRole('button', { name: /Key stats/ })
  if (fold.getAttribute('aria-expanded') === 'false') fireEvent.click(fold)
}

const R = 'Recorded from 2016-17.'
const valued = (): string => document.querySelector('[data-section-valued]')?.textContent ?? ''

describe('a category section’s count line (T1917)', () => {
  it('drops only "each with its reason" when the reasons are said below', () => {
    draw([line('pts', '21.4', null), line('defl', '—', R), line('scr', '—', R)], [])
    expect(valued()).toBe(
      '1 of 3 have a value here; the rest are not recorded for this league or scope.'
    )
    expect(document.querySelector('[data-shared-reason]')?.textContent).toBe(R)
  })

  it('promises each its own reason when one line is missing and keeps it', () => {
    draw([line('pts', '21.4', null), line('defl', '—', R)], [])
    expect(valued()).toBe(
      '1 of 2 have a value here; the rest are not recorded for this league or scope, each with its reason.'
    )
    expect(document.querySelector('[data-shared-reason]')).toBeNull()
  })

  it('promises no reason where a missing line has none from the read', () => {
    // One missing line, so nothing is said below it, and the read gives it no reason.
    draw([line('pts', '21.4', null), line('scr', '—', null)], [])
    expect(valued()).toBe(
      '1 of 2 have a value here; the rest are not recorded for this league or scope.'
    )
    expect(document.querySelector('[data-shared-reason]')).toBeNull()
  })

  it('counts a shared reason beside a missing line with no reason, saying nothing for that one', () => {
    draw([line('pts', '21.4', null), line('defl', '—', R), line('scr', '—', null)], [])
    expect(document.querySelector('[data-shared-reason]')?.textContent).toBe(`1 figure: ${R}`)
    expect(valued()).toBe(
      '1 of 3 have a value here; the rest are not recorded for this league or scope.'
    )
  })

  it('leaves out a note restating a line’s reason and keeps one on a metric with a value', () => {
    draw(
      [line('pts', '21.4', null), line('defl', '—', R), line('scr', '—', R)],
      ['defl: starts in 2016-17.', 'pts: starts in 1996-97.']
    )
    expect(screen.queryByText('defl: starts in 2016-17.')).toBeNull()
    expect(screen.getByText('pts: starts in 1996-97.')).toBeTruthy()
  })
})

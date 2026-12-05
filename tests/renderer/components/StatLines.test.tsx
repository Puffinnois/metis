// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { StatSection } from '@/components/stats/StatLines'
import { GlanceStrip } from '@/components/stats/PageHero'
import type { StatLine } from '@/lib/stats/dashboard'

afterEach(cleanup)

const line = (over: Partial<StatLine>): StatLine => ({
  metric: 'bpm',
  label: 'Box Plus/Minus',
  value: '—',
  percentile: null,
  rank: null,
  missing: null,
  title: '',
  info: undefined,
  ...over
})

/** The college leagues' reason for Box Plus/Minus, as long as it reads on the page. */
const LONG =
  "Not computed for the college leagues: Metis's BPM uses coefficients fitted on the NBA's seasons, which are not refitted on college basketball. SportsDataverse's box-score BPM is shown under its own name."

describe('a stat line with no value', () => {
  it('keeps a reason of any length to one line of its row, the whole of it on hover', () => {
    render(
      <StatSection
        section={{
          title: 'Composite',
          lines: [
            line({ missing: LONG }),
            line({ metric: 'pm', label: 'Plus-minus', value: '1.2', percentile: 60, rank: '9th' })
          ]
        }}
      />
    )
    const reason = screen.getByText(LONG)
    expect(reason.getAttribute('title')).toBe(LONG)
    // Cut to its own row rather than wrapped over the next one.
    expect(reason.className).toContain('truncate')
    expect(reason.className).toContain('min-w-0')
  })

  it('keeps a value below the sample with an empty track, the reason once and on hover', () => {
    const { container } = render(
      <StatSection
        section={{
          title: 'Shooting',
          lines: [
            line({ metric: 'fg3_pct', value: '38.5%' }),
            line({ metric: 'ft_pct', label: 'Free throws', value: '81.0%' })
          ]
        }}
      />
    )
    expect(screen.getByText('38.5%')).toBeTruthy()
    const tracks = container.querySelectorAll('[data-below-sample]')
    expect(tracks).toHaveLength(2)
    expect(tracks[0].getAttribute('title')).toBe('Below the qualifying sample')
    // Said once for the section, not on every line.
    expect(
      screen
        .getAllByText(/below the qualifying sample/i)
        .filter((e) => !e.classList.contains('sr-only'))
    ).toHaveLength(1)
  })

  it('says a reason several lines share once under the section, each line keeping it on hover (T1917)', () => {
    const TRACKED = 'Tracked from 2013-14.'
    const { container } = render(
      <StatSection
        section={{
          title: 'Tracking',
          lines: [
            line({ metric: 'dist_miles', label: 'Distance', missing: TRACKED }),
            line({ metric: 'touches', label: 'Touches', missing: TRACKED }),
            line({ metric: 'pts', label: 'Points', value: '21.4', percentile: 70, rank: '30th' })
          ]
        }}
      />
    )
    expect(
      screen.getAllByText(TRACKED).filter((e) => !e.classList.contains('sr-only'))
    ).toHaveLength(1)
    expect(container.querySelector('[data-shared-reason]')?.textContent).toBe(TRACKED)
    for (const m of ['dist_miles', 'touches']) {
      expect(container.querySelector(`[data-metric="${m}"] [title="${TRACKED}"]`)).toBeTruthy()
    }
  })

  it('says each of several reasons once with its count, the lines quiet, each keeping its own on hover', () => {
    const { container } = render(
      <StatSection
        section={{
          title: 'Mixed',
          lines: [
            line({ metric: 'a', label: 'A', missing: 'Tracked from 2013-14.' }),
            line({ metric: 'b', label: 'B', missing: 'Recorded from 1996-97.' }),
            line({ metric: 'd', label: 'D', missing: 'Tracked from 2013-14.' }),
            line({ metric: 'c', label: 'C' })
          ]
        }}
      />
    )
    expect(
      [...container.querySelectorAll('[data-shared-reason]')].map((e) => e.textContent)
    ).toEqual(['2 figures: Tracked from 2013-14.', '1 figure: Recorded from 1996-97.'])
    // Quiet lines: the reason is not shown on them, only kept for the screen reader.
    expect(
      screen.getAllByText('Tracked from 2013-14.').every((e) => e.classList.contains('sr-only'))
    ).toBe(true)
    expect(
      container.querySelector('[data-metric="b"] [title="Recorded from 1996-97."]')
    ).toBeTruthy()
    expect(
      container.querySelector('[data-metric="d"] [title="Tracked from 2013-14."]')
    ).toBeTruthy()
  })

  it('keeps the reason on the line when only one figure is missing', () => {
    const { container } = render(
      <StatSection
        section={{
          title: 'One',
          lines: [
            line({ metric: 'a', label: 'A', missing: 'Tracked from 2013-14.' }),
            line({ metric: 'p', label: 'P', value: '21.4', percentile: 70, rank: '30th' })
          ]
        }}
      />
    )
    expect(screen.getByText('Tracked from 2013-14.')).toBeTruthy()
    expect(container.querySelector('[data-shared-reason]')).toBeNull()
  })
})

describe('the hero strip (T1917)', () => {
  it('says the reason its lines share once under it, each line keeping its own', () => {
    const R = 'Recorded from 2013-14.'
    const { container } = render(
      <GlanceStrip
        title="At a glance"
        lines={[
          line({ metric: 'pts', label: 'Points', value: '21.4', percentile: 70, rank: '30th' }),
          line({ metric: 'usg_pct', label: 'Usage', missing: R }),
          line({ metric: 'per', label: 'PER', missing: R })
        ]}
      />
    )
    expect(
      [...container.querySelectorAll('[data-shared-reason]')].map((e) => e.textContent)
    ).toEqual([R])
    for (const m of ['usg_pct', 'per']) {
      const own = container.querySelector(`[data-metric="${m}"] [title="${R}"]`)
      expect(own?.querySelector('.sr-only')?.textContent).toBe(R)
    }
  })
})

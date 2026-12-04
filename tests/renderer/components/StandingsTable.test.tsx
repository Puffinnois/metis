// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { StandingsCard } from '@/components/stats/StandingsTable'
import { RowLogo } from '@/components/stats/RowLogo'
import { PicturesContext } from '@/lib/picturesState'
import type { StandingRow } from '@/lib/stats/standings'

afterEach(cleanup)

const row = (i: number, rank: string): StandingRow => ({
  key: String(i),
  teamId: String(i),
  rank,
  name: `Team ${i}`,
  code: `T${i}`,
  cells: ['1', '1']
})

describe('the standings card (T1907)', () => {
  it('draws the playoff line after the sixth row when two teams share the sixth rank', () => {
    // Ranks as a league publishes a tie: two sixths and no seventh.
    const ranks = ['1', '2', '3', '4', '5', '6', '6', '8', '9', '10', '11', '12']
    render(
      <StandingsCard
        table={{ title: 'East', rows: ranks.map((r, i) => row(i + 1, r)) }}
        head={['#', 'Team', 'W', 'L']}
        headCells={['#', 'Team', 'W', 'L']}
        columns="40px 1fr 40px 40px"
        lines={{ playoffAfter: 6, playInAfter: 10 }}
        league="nba"
        leagueName="NBA"
        isFavourite={() => false}
        onOpen={vi.fn()}
        minWidth={600}
      />
    )
    const rows = screen.getAllByRole('row').filter((r) => r.tagName === 'BUTTON')
    const tops = rows.map((r) => r.style.borderTop)
    expect(tops[6]).toBe('2px solid var(--cobalt)')
    expect(tops[10]).toBe('2px dashed var(--fg-3)')
    expect(tops.filter((t) => t.startsWith('2px')).length).toBe(2)
  })
})

describe('RowLogo', () => {
  it('is decorative beside the name, and asks for its picture lazily', () => {
    render(
      <PicturesContext.Provider value={{ on: true, available: true }}>
        <span>
          <RowLogo league="nba" teamId="10" name="Boston Celtics" code="BOS" />
          Boston Celtics
        </span>
      </PicturesContext.Provider>
    )
    expect(screen.queryByRole('img', { name: /logo/ })).toBeNull()
    const logo = document.querySelector('[data-picture="team"]') as HTMLElement
    expect(logo.getAttribute('aria-hidden')).toBe('true')
    const img = logo.querySelector('img') as HTMLImageElement
    expect(img.getAttribute('loading')).toBe('lazy')
    expect(img.getAttribute('decoding')).toBe('async')
    expect(img.getAttribute('alt')).toBe('')
  })

  it('names no " logo" for a player without a team', () => {
    render(<RowLogo league="nba" teamId={null} name="Someone" code={null} />)
    expect(document.body.textContent).not.toMatch(/logo/)
    expect(screen.queryByRole('img')).toBeNull()
  })
})

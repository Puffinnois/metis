// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StatsGlossary } from '@/screens/stats/StatsGlossary'
import { catalogueFixture } from '../../fixtures/catalogue'

afterEach(cleanup)

const CATALOGUE = catalogueFixture()
const marked = (): string[] =>
  [...document.querySelectorAll<HTMLElement>('[data-glossary-entry][data-arrived]')].map(
    (e) => e.dataset.glossaryEntry!
  )

// D9 of the review: the mark belongs to the arrival. The shell holds it (never the screen's kept
// state, so a relaunch or the nav's Glossary has none); asking anything else here lets it go.
describe('the Glossary’s arrival mark (T1910)', () => {
  it('marks the entry a doorway came for, and nothing without one', () => {
    Element.prototype.scrollIntoView = vi.fn()
    const { rerender } = render(<StatsGlossary catalogue={CATALOGUE} arrived="ast" />)
    expect(marked()).toEqual(['ast'])
    rerender(<StatsGlossary catalogue={CATALOGUE} />)
    expect(marked()).toEqual([])
  })

  it('goes with a change of the search or of any filter', () => {
    Element.prototype.scrollIntoView = vi.fn()
    const pick = (title: string): void => {
      const select = screen.getByRole<HTMLSelectElement>('combobox', { name: title })
      fireEvent.change(select, { target: { value: select.options[1].value } })
    }
    const changes: Array<[string, () => void]> = [
      [
        'search',
        () =>
          fireEvent.change(screen.getByRole('textbox', { name: 'Search metrics' }), {
            target: { value: 'rebounds' }
          })
      ],
      ['kind', () => fireEvent.click(screen.getByRole('radio', { name: 'Teams' }))],
      ['category', () => pick('Category')],
      ['source', () => pick('Source')],
      ['stability', () => pick('Stability')]
    ]
    for (const [what, change] of changes) {
      const onArrive = vi.fn()
      render(<StatsGlossary catalogue={CATALOGUE} arrived="ast" onArrive={onArrive} />)
      change()
      expect([what, onArrive.mock.calls]).toEqual([what, [['']]])
      cleanup()
    }
    // Five renders of the whole Glossary, over 800 cards each.
  }, 30_000)
})

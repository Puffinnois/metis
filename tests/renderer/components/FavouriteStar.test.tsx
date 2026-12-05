// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor
} from '@testing-library/react'
import { FavouriteMark, FavouriteName, FavouriteStar } from '@/components/stats/FavouriteStar'
import { MiniTable } from '@/components/stats/parts'
import { FAV_GUTTER_EDGE } from '@/lib/stats/favourites'
import { FavouritesContext, type Favourites } from '@/lib/stats/favourites'
import { emptyFavourites } from '@shared/favourites'
import {
  canUndo,
  pushUndo,
  resetUndo,
  undoLast,
  undoStep,
  undoSteps,
  useUndoHandler,
  useUndoToast
} from '@/lib/undo'
import { starsPlace, undoStar, type StarStep } from '@/lib/stats/tray'

/** The star (D49): its states, its label, and a click that stays its own. */
function provider(players: string[] = [], teams: string[] = []): Favourites {
  const p = new Set(players)
  const t = new Set(teams)
  return {
    players: p,
    teams: t,
    isFavourite: (kind, id) => (kind === 'player' ? p : t).has(id),
    toggle: vi.fn(() => Promise.resolve('stored' as const)),
    all: emptyFavourites(),
    ready: true
  }
}

function renderIn(favourites: Favourites | null, ui: React.ReactNode): ReturnType<typeof render> {
  return render(
    favourites ? (
      <FavouritesContext.Provider value={favourites}>{ui}</FavouritesContext.Provider>
    ) : (
      ui
    )
  )
}

beforeEach(() => resetUndo())
afterEach(() => {
  cleanup()
  resetUndo()
})

describe('FavouriteStar', () => {
  it('is an outlined button naming the player when off', () => {
    const f = provider()
    renderIn(f, <FavouriteStar kind="player" id="1628369" name="Jayson Tatum" />)
    const star = screen.getByRole('button', { name: 'Add Jayson Tatum to favourites' })
    expect(star.getAttribute('aria-pressed')).toBe('false')
    expect(star.className).toContain('text-fg-3')
    expect(star.querySelector('svg')?.getAttribute('fill')).toBe('none')
  })

  it('is filled gold and says it removes when on', () => {
    const f = provider([], ['1610612738'])
    renderIn(f, <FavouriteStar kind="team" id="1610612738" name="Boston Celtics" size="lg" />)
    const star = screen.getByRole('button', { name: 'Remove Boston Celtics from favourites' })
    expect(star.getAttribute('aria-pressed')).toBe('true')
    expect(star.className).toContain('text-fav')
    expect(star.querySelector('svg')?.getAttribute('fill')).toBe('currentColor')
  })

  it('a player and a team with the same id are different stars', () => {
    const f = provider(['5'])
    renderIn(f, <FavouriteStar kind="team" id="5" name="Team Five" />)
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('false')
  })

  it('toggles on a click that never reaches the row it sits on', () => {
    const f = provider()
    const onRow = vi.fn()
    renderIn(
      f,
      <table>
        <tbody>
          <tr onClick={onRow}>
            <td>
              <FavouriteStar kind="player" id="1" name="Someone" reveal />
            </td>
          </tr>
        </tbody>
      </table>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Add Someone to favourites' }))
    expect(f.toggle).toHaveBeenCalledWith('player', '1', 'Someone')
    expect(onRow).not.toHaveBeenCalled()
  })

  it('is reached by the keyboard, and shown on its row’s hover or focus while off', () => {
    const f = provider(['2'])
    renderIn(
      f,
      <>
        <FavouriteStar kind="player" id="1" name="Off" reveal />
        <FavouriteStar kind="player" id="2" name="On" reveal />
      </>
    )
    const off = screen.getByRole('button', { name: 'Add Off to favourites' })
    const on = screen.getByRole('button', { name: 'Remove On from favourites' })
    // A real button, in the tab order, hidden by opacity alone so it keeps its room.
    expect(off.tagName).toBe('BUTTON')
    expect(off.tabIndex).toBe(0)
    expect(off.className).toContain('opacity-0')
    expect(off.className).toContain('group-hover/fav:opacity-100')
    expect(off.className).toContain('group-focus-within/fav:opacity-100')
    expect(on.className).not.toContain('opacity-0')
    off.focus()
    expect(document.activeElement).toBe(off)
  })

  it('is not drawn outside a favourites provider', () => {
    const { container } = renderIn(null, <FavouriteStar kind="player" id="1" name="Someone" />)
    expect(container.innerHTML).toBe('')
  })
})

describe('FavouriteMark and FavouriteName (T1601.2)', () => {
  it('is a static gold star for a favourite, labelled, never a button', () => {
    renderIn(provider(['1']), <FavouriteMark kind="player" id="1" />)
    const mark = screen.getByRole('img', { name: 'Favourite' })
    expect(mark.className).toContain('text-fav')
    expect(mark.querySelector('svg')?.getAttribute('fill')).toBe('currentColor')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('draws nothing for a row that is not a favourite, or a team sharing the id', () => {
    const { container } = renderIn(
      provider(['1']),
      <>
        <FavouriteMark kind="player" id="2" />
        <FavouriteMark kind="team" id="1" />
        <FavouriteMark kind="player" id={null} />
      </>
    )
    expect(container.innerHTML).toBe('')
  })

  it('puts the mark before a favourite’s name, and leaves another name alone', () => {
    renderIn(
      provider([], ['1610612738']),
      <>
        <FavouriteName kind="team" id="1610612738">
          Boston Celtics
        </FavouriteName>
        <FavouriteName kind="team" id="1610612747">
          Los Angeles Lakers
        </FavouriteName>
      </>
    )
    const marked = screen.getByText('Boston Celtics').parentElement!
    expect(marked.firstElementChild?.getAttribute('aria-label')).toBe('Favourite')
    const plain = screen.getByText('Los Angeles Lakers').parentElement!
    expect(plain.children).toHaveLength(1)
  })

  it('edges a favourite row of a small table in its gutter, its grid unchanged', () => {
    renderIn(
      provider(['1']),
      <MiniTable
        label="Players"
        columns="1fr 40px"
        head={['Player', 'PTS']}
        rows={[
          { key: '1', favourite: true, cells: ['One', '30'] },
          { key: '2', cells: ['Two', '20'] }
        ]}
      />
    )
    const [, fav, plain] = screen.getAllByRole('row')
    // A bar 8 px left of the row, in the table's gutter, never on the first cell.
    expect(fav.className).toContain('before:-left-2')
    expect(fav.className).toContain('before:bg-fav')
    expect(plain.className).not.toContain('before:bg-fav')
    expect(fav.style.gridTemplateColumns).toBe(plain.style.gridTemplateColumns)
    expect(fav.className.replace(` ${FAV_GUTTER_EDGE}`, '')).toBe(plain.className)
    // The gutter is taken back by the margin, so every cell stays where it was.
    const table = screen.getByRole('table')
    expect(table.className).toContain('-ml-2')
    expect(table.className).toContain('pl-2')
  })
})

describe('a star is a step of undo (T1916)', () => {
  function Toast(): React.JSX.Element {
    return <output data-toast="">{useUndoToast()?.text ?? ''}</output>
  }

  it('records a star set, quietly, at the league’s star place', () => {
    const f = provider()
    renderIn(f, <FavouriteStar kind="player" id="1" name="Someone" />)
    fireEvent.click(screen.getByRole('button', { name: 'Add Someone to favourites' }))
    expect(undoSteps().at(-1)).toMatchObject({
      place: 'stars|nba',
      label: 'starring Someone',
      kind: 'lasting',
      data: { kind: 'player', id: '1', name: 'Someone', on: false }
    })
  })

  it('records a star taken off with the toast and its Undo', () => {
    const f = provider([], ['5'])
    renderIn(
      f,
      <>
        <FavouriteStar kind="team" id="5" name="Team Five" />
        <Toast />
      </>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Remove Team Five from favourites' }))
    expect(undoSteps().at(-1)?.data).toEqual({ kind: 'team', id: '5', name: 'Team Five', on: true })
    expect(document.querySelector('[data-toast]')?.textContent).toBe('Took the star off Team Five')
  })

  it('drops its step and toast when the write fails, and says so', async () => {
    const f = provider([], ['5'])
    vi.mocked(f.toggle).mockResolvedValue('failed')
    renderIn(
      f,
      <>
        <FavouriteStar kind="team" id="5" name="Team Five" />
        <Toast />
      </>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Remove Team Five from favourites' }))
    await waitFor(() => expect(undoSteps()).toHaveLength(0))
    expect(document.querySelector('[data-toast]')?.textContent).toBe(
      'Could not take the star off Team Five: it was not saved'
    )
  })

  /** A provider whose toggle really changes its players' set, answering `stored`. */
  function live(players: string[], stored = true): Favourites {
    const f = provider(players)
    const set = f.players as Set<string>
    vi.mocked(f.toggle).mockImplementation(async (_kind, id) => {
      if (!stored) return 'failed'
      if (set.has(id)) set.delete(id)
      else set.add(id)
      return 'stored'
    })
    return f
  }
  const undoStars = (f: Favourites): void =>
    void renderHook(() => useUndoHandler(starsPlace('nba'), (d) => undoStar(f, d as StarStep)))

  it('drops each failed write’s own step: a star set then taken off at once, both failing', async () => {
    const f = provider()
    const set = f.players as Set<string>
    // The first write fails under the second (superseded), the second fails as the latest.
    vi.mocked(f.toggle).mockResolvedValueOnce('superseded').mockResolvedValueOnce('failed')
    const ui = (): React.JSX.Element => (
      <>
        <FavouriteStar kind="player" id="1" name="One" />
        <Toast />
      </>
    )
    const { rerender } = renderIn(f, ui())
    fireEvent.click(screen.getByRole('button', { name: 'Add One to favourites' }))
    set.add('1')
    rerender(<FavouritesContext.Provider value={f}>{ui()}</FavouritesContext.Provider>)
    fireEvent.click(screen.getByRole('button', { name: 'Remove One from favourites' }))
    await waitFor(() => expect(undoSteps()).toHaveLength(0))
    // Said once, for the write that decided.
    expect(document.querySelector('[data-toast]')?.textContent).toBe(
      'Could not take the star off One: it was not saved'
    )
  })

  it('keeps a star’s toast, and its Undo, after another star (T1916)', async () => {
    const f = live(['1'])
    undoStars(f)
    renderIn(
      f,
      <>
        <FavouriteStar kind="player" id="1" name="One" />
        <FavouriteStar kind="player" id="2" name="Two" />
        <Toast />
      </>
    )
    const toast = renderHook(() => useUndoToast())
    fireEvent.click(screen.getByRole('button', { name: 'Remove One from favourites' }))
    const taken = toast.result.current?.step
    fireEvent.click(screen.getByRole('button', { name: 'Add Two to favourites' }))
    await waitFor(() => expect(f.players.has('2')).toBe(true))
    // Stars stand alone: the later star leaves the toast, and its Undo puts One back.
    expect(toast.result.current?.step).toBe(taken)
    await act(() => undoStep(taken!))
    expect(f.players.has('1')).toBe(true)
    expect(f.players.has('2')).toBe(true)
    expect(toast.result.current?.text).toBe('Undone: taking the star off One')
  })

  it('refuses a star’s undo when there is nothing to put back', async () => {
    const f = live(['1'])
    undoStars(f)
    const toast = renderHook(() => useUndoToast())
    // Taken off, then starred again elsewhere: One is a favourite already.
    pushUndo(
      starsPlace('nba'),
      'taking the star off One',
      { kind: 'player', id: '1', name: 'One', on: true },
      { kind: 'lasting' }
    )
    await act(() => undoLast(starsPlace('nba')))
    expect(f.toggle).not.toHaveBeenCalled()
    expect(toast.result.current?.text).toBe('Not undone: One is already starred')
    expect(canUndo(starsPlace('nba'))).toBe(false)
  })

  it('keeps a star’s failed undo once, then drops it (T1915’s rule)', async () => {
    const f = live([], false)
    undoStars(f)
    const toast = renderHook(() => useUndoToast())
    pushUndo(
      starsPlace('nba'),
      'taking the star off One',
      { kind: 'player', id: '1', name: 'One', on: true },
      { kind: 'lasting' }
    )
    await act(() => undoLast(starsPlace('nba')))
    expect(toast.result.current?.text).toBe(
      'Could not undo taking the star off One: it was not saved'
    )
    expect(canUndo(starsPlace('nba'))).toBe(true)
    await act(() => undoLast(starsPlace('nba')))
    expect(toast.result.current?.text).toBe(
      'Could not undo taking the star off One: it was not saved; left as it is'
    )
    expect(canUndo(starsPlace('nba'))).toBe(false)
  })
})

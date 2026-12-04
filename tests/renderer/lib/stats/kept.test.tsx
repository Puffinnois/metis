// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import {
  KEEP_BYTES,
  KEEP_ENTRIES,
  keepValue,
  keptSize,
  noteBuilt,
  peekKept,
  pendingKept,
  readKept,
  sizeOf
} from '@/lib/stats/kept'
import { api } from '@/lib/api'
import { setLeague } from '@/lib/stats/league'
import { usePlayerInfo, useStatsQuery } from '@/lib/stats/useStats'
import type { StatsQuery, StatsResult } from '@shared/stats/types'

vi.mock('@/lib/api', () => ({ api: { stats: { query: vi.fn(), player: vi.fn() } } }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  act(() => setLeague('nba'))
})

describe('what the screens read, kept in the renderer (T1909)', () => {
  it('is kept under the league’s build time and dropped when the tables are built again', async () => {
    noteBuilt('nba', 'b1')
    noteBuilt('wnba', 'w1')
    expect(await readKept('nba', 'b1', 'k', async () => 1)).toBe(1)
    expect(await readKept('wnba', 'w1', 'k', async () => 2)).toBe(2)
    expect(peekKept('nba', 'b1', 'k')).toBe(1)
    // A read answers from the store and asks nothing.
    const read = vi.fn(async () => 9)
    expect(await readKept('nba', 'b1', 'k', read)).toBe(1)
    expect(read).not.toHaveBeenCalled()
    // A refresh of the NBA drops the NBA's answers only.
    noteBuilt('nba', 'b2')
    expect(peekKept('nba', 'b1', 'k')).toBeUndefined()
    expect(peekKept('nba', 'b2', 'k')).toBeUndefined()
    expect(peekKept('wnba', 'w1', 'k')).toBe(2)
    // Hearing the same build time again drops nothing.
    noteBuilt('wnba', 'w1')
    expect(peekKept('wnba', 'w1', 'k')).toBe(2)
  })

  it('keeps nothing asked under an older build time, without one, or that failed', async () => {
    noteBuilt('nba', 'b2')
    expect(await readKept('nba', 'b1', 'old', async () => 1)).toBe(1)
    expect(peekKept('nba', 'b1', 'old')).toBeUndefined()
    expect(peekKept('nba', 'b2', 'old')).toBeUndefined()
    expect(await readKept('nba', null, 'none', async () => 1)).toBe(1)
    expect(peekKept('nba', null, 'none')).toBeUndefined()
    await expect(
      readKept('nba', 'b2', 'bad', async () => Promise.reject(new Error('worker gone')))
    ).rejects.toThrow('worker gone')
    expect(peekKept('nba', 'b2', 'bad')).toBeUndefined()
    expect(await readKept('nba', 'b2', 'bad', async () => 3)).toBe(3)
  })

  it('does not keep an answer whose tables were built again while it was read', async () => {
    noteBuilt('nba', 'b1')
    let answer: (v: number) => void = () => undefined
    const asked = readKept('nba', 'b1', 'k', () => new Promise<number>((r) => (answer = r)))
    noteBuilt('nba', 'b2')
    answer(1)
    expect(await asked).toBe(1)
    expect(peekKept('nba', 'b1', 'k')).toBeUndefined()
    expect(peekKept('nba', 'b2', 'k')).toBeUndefined()
  })

  it('joins a read already under way rather than asking twice', async () => {
    noteBuilt('nba', 'b1')
    let answer: (v: number) => void = () => undefined
    const read = vi.fn(() => new Promise<number>((r) => (answer = r)))
    const first = readKept('nba', 'b1', 'k', read)
    expect(pendingKept('nba', 'b1', 'k')).toBe(true)
    const second = readKept('nba', 'b1', 'k', read)
    answer(5)
    expect(await Promise.all([first, second])).toEqual([5, 5])
    expect(read).toHaveBeenCalledTimes(1)
    expect(pendingKept('nba', 'b1', 'k')).toBe(false)
  })

  it('is bounded: the least recently used goes first, by count and by size', async () => {
    noteBuilt('nba', 'b1')
    for (let i = 0; i < KEEP_ENTRIES + 5; i++) keepValue('nba', 'b1', `n${i}`, i)
    expect(keptSize().entries).toBe(KEEP_ENTRIES)
    expect(peekKept('nba', 'b1', 'n0')).toBeUndefined()
    expect(peekKept('nba', 'b1', `n${KEEP_ENTRIES + 4}`)).toBe(KEEP_ENTRIES + 4)
    // Used again, an old answer is kept over newer ones.
    await readKept('nba', 'b1', 'n5', async () => -1)
    keepValue('nba', 'b1', 'new', 'x')
    expect(peekKept('nba', 'b1', 'n5')).toBe(5)
    expect(peekKept('nba', 'b1', 'n6')).toBeUndefined()
    // By size: a board as big as the whole allowance pushes out everything older, but itself stays.
    keepValue('wnba', 'w1', 'big', 'x'.repeat(KEEP_BYTES / 2))
    expect(keptSize().entries).toBe(1)
    expect(peekKept('nba', 'b1', 'new')).toBeUndefined()
    expect(peekKept('wnba', 'w1', 'big')).toHaveLength(KEEP_BYTES / 2)
  })

  it('estimates a board’s size from a sample of its rows', () => {
    const row = { id: '1', name: 'Luka Dončić', values: { pts: { value: 33.2, rank: 1 } } }
    const one = sizeOf([row])
    const many = sizeOf(Array.from({ length: 1000 }, () => row))
    // An array costs its slots and its items: a thousand rows like this one, from a sample of 24.
    const perRow = one - (32 + 8)
    expect(many).toBe(32 + 1000 * 8 + 1000 * perRow)
    expect(sizeOf(new Map([['a', 'bb']]))).toBeGreaterThan(sizeOf('bb'))
  })
})

const result = (name: string): StatsResult =>
  ({ rows: [{ id: name, name }], total: 1 }) as unknown as StatsResult
const Q = { entity: 'player', metrics: ['pts'] } as unknown as StatsQuery

function Board({ version }: { version: string }): React.JSX.Element {
  const { result: r, loading } = useStatsQuery(Q, version)
  return (
    <p>
      {loading ? 'loading' : ''}
      {(r?.rows[0] as { name?: string } | undefined)?.name ?? 'none'}
    </p>
  )
}

describe('a board opened again (T1909)', () => {
  it('shows what was read in its first render, and another league’s rows never', async () => {
    vi.mocked(api.stats.query).mockImplementation(async (league) =>
      result(league === 'nba' ? 'Luka Dončić' : 'A’ja Wilson')
    )
    render(<Board version="b1" />)
    expect(await screen.findByText('Luka Dončić')).toBeTruthy()
    cleanup()
    render(<Board version="b1" />)
    expect(screen.getByText('Luka Dončić')).toBeTruthy()
    expect(api.stats.query).toHaveBeenCalledTimes(1)
    cleanup()
    // The same query in another league, under the same build time text: its own read, its own rows.
    act(() => setLeague('wnba'))
    render(<Board version="b1" />)
    expect(screen.queryByText('Luka Dončić')).toBeNull()
    expect(await screen.findByText('A’ja Wilson')).toBeTruthy()
    // A refresh: the new build time reads again.
    noteBuilt('wnba', 'b2')
    cleanup()
    render(<Board version="b2" />)
    expect(screen.getByText(/loading/)).toBeTruthy()
    expect(await screen.findByText('A’ja Wilson')).toBeTruthy()
    expect(api.stats.query).toHaveBeenCalledTimes(3)
  })
})

/** A board on its own query: the per-game, totals or sorted board. */
function Held({ q, version = 'b1' }: { q: StatsQuery; version?: string }): React.JSX.Element {
  const { result: r, loading } = useStatsQuery(q, version)
  return (
    <p>
      {loading ? 'loading ' : ''}
      {(r?.rows[0] as { name?: string } | undefined)?.name ?? 'none'}
    </p>
  )
}

const query = (mode: string, sort = 'pts'): StatsQuery =>
  ({ entity: 'player', metrics: ['pts'], mode, sort }) as unknown as StatsQuery

/** Fills the store past its count with other answers, so the oldest go. */
const crowd = (): void => {
  for (let i = 0; i < KEEP_ENTRIES; i++) keepValue('nba', 'b1', `other|${i}`, i)
}

describe('what a screen has shown, held by the screen (T1909)', () => {
  it('holds the rows last seen, kept ones too, while a query not kept is read', async () => {
    noteBuilt('nba', 'b1')
    keepValue('nba', 'b1', `q|${JSON.stringify(query('perGame'))}`, result('Per game'))
    let answer: (r: StatsResult) => void = () => undefined
    vi.mocked(api.stats.query)
      .mockResolvedValueOnce(result('Totals'))
      .mockImplementationOnce(() => new Promise<StatsResult>((r) => (answer = r)))
    const { rerender } = render(<Held q={query('totals')} />)
    expect(await screen.findByText('Totals')).toBeTruthy()
    // Per game, from the store: shown at once, nothing asked.
    rerender(<Held q={query('perGame')} />)
    expect(screen.getByText('Per game')).toBeTruthy()
    expect(api.stats.query).toHaveBeenCalledTimes(1)
    // A sort not kept: the per-game rows stay while it loads, never the totals before them.
    rerender(<Held q={query('perGame', 'ast')} />)
    expect(screen.getByText('loading Per game')).toBeTruthy()
    await act(async () => answer(result('By assists')))
    expect(screen.getByText('By assists')).toBeTruthy()
  })

  it('keeps an answer on screen when the store drops it, and asks nothing again', async () => {
    noteBuilt('nba', 'b1')
    keepValue('nba', 'b1', `q|${JSON.stringify(query('perGame'))}`, result('Per game'))
    keepValue('nba', 'b1', 'playerInfo|b1|1', { name: 'Luka Dončić' })
    function Page({ n }: { n: number }): React.JSX.Element {
      const info = usePlayerInfo('1', 'b1')
      const { result: r } = useStatsQuery(query('perGame'), 'b1')
      return (
        <p>
          {n} {(info.value as { name?: string } | null)?.name ?? 'no info'}{' '}
          {(r?.rows[0] as { name?: string } | undefined)?.name ?? 'none'}
        </p>
      )
    }
    const { rerender } = render(<Page n={1} />)
    expect(screen.getByText('1 Luka Dončić Per game')).toBeTruthy()
    act(() => crowd())
    expect(peekKept('nba', 'b1', 'playerInfo|b1|1')).toBeUndefined()
    // An unrelated render: the same rows, no loading, nothing read again.
    rerender(<Page n={2} />)
    expect(screen.getByText('2 Luka Dončić Per game')).toBeTruthy()
    expect(api.stats.query).not.toHaveBeenCalled()
    expect(api.stats.player).not.toHaveBeenCalled()
  })
})

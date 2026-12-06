import { describe, expect, it } from 'vitest'
import {
  emptyRail,
  hiddenNote,
  INDEX_ROWS,
  moreRows,
  moreTarget,
  playerIndex,
  railCount
} from '@/lib/stats/playerSearch'
import { LEAGUES } from '@shared/leagues'
import type { StatsIndexedPlayer } from '@shared/stats/types'

/** NCAA Men's index as the worker orders it: the newest season first, then by name. */
const NCAAM: StatsIndexedPlayer[] = [
  { id: '5142718', name: 'Jayden Quaintance', lastSeason: 2026, team: 'UK' },
  { id: '4432573', name: 'Cooper Flagg', lastSeason: 2025, team: 'DUKE' },
  { id: '77', name: 'Ace Flaggstaff', lastSeason: 2023, team: null },
  { id: '78', name: 'Luka Šamanić', lastSeason: 2024, team: 'GT' }
]
const none = new Set<string>()

describe('the search beyond the ranked rows (T1304.5)', () => {
  it('finds anyone with a page in the league, in any season, with their last team and season', () => {
    const { rows, hidden } = moreRows(playerIndex(NCAAM), 'Flagg', none, LEAGUES.ncaam)
    expect(rows).toEqual([
      {
        id: '4432573',
        name: 'Cooper Flagg',
        detail: 'DUKE · 2024-25',
        season: 2025,
        title: 'Open Cooper Flagg’s page, 2024-25'
      },
      {
        id: '77',
        name: 'Ace Flaggstaff',
        detail: '2022-23',
        season: 2023,
        title: 'Open Ace Flaggstaff’s page, 2022-23'
      }
    ])
    expect(hidden).toBe(0)
  })

  it('leaves out those the ranked rows already list', () => {
    const { rows } = moreRows(playerIndex(NCAAM), 'flagg', new Set(['4432573']), LEAGUES.ncaam)
    expect(rows.map((r) => r.name)).toEqual(['Ace Flaggstaff'])
  })

  it('matches as the rail does: any case, accents ignored, a full name', () => {
    const index = playerIndex(NCAAM)
    expect(moreRows(index, 'jayden quaintance', none, LEAGUES.ncaam).rows[0].id).toBe('5142718')
    expect(moreRows(index, 'SAMANIC', none, LEAGUES.ncaam).rows[0].id).toBe('78')
  })

  // B8: the rail's "Not ranked here" rows find the spaced form too, and keep every other match.
  it('finds a name typed with its hyphen as a space, the rest as before', () => {
    const index = playerIndex([
      { id: 'k', name: 'Karl-Anthony Towns', lastSeason: 2026, team: 'NYK' },
      { id: 'a', name: 'Anthony Edwards', lastSeason: 2026, team: 'MIN' },
      { id: 'c', name: 'Carmelo Anthony', lastSeason: 2022, team: 'LAL' }
    ])
    const ids = (search: string): string[] =>
      moreRows(index, search, none, LEAGUES.nba).rows.map((r) => r.id)
    expect(ids('karl anthony')).toEqual(['k'])
    expect(ids('anthony')).toEqual(['k', 'a', 'c'])
    expect(ids('karlanthony')).toEqual(['k'])
  })

  it('waits for two letters and for the index', () => {
    expect(moreRows(playerIndex(NCAAM), 'f', none, LEAGUES.ncaam).rows).toEqual([])
    expect(moreRows(null, 'flagg', none, LEAGUES.ncaam).rows).toEqual([])
  })

  it('lists a page of rows and counts the rest', () => {
    const many = Array.from({ length: INDEX_ROWS + 7 }, (_, i) => ({
      id: String(i),
      name: `Smith ${i}`,
      lastSeason: 2026,
      team: 'X'
    }))
    const { rows, hidden } = moreRows(playerIndex(many), 'smith', none, LEAGUES.wnba)
    expect(rows).toHaveLength(INDEX_ROWS)
    expect(rows[0].detail).toBe('X · 2026')
    expect(hidden).toBe(7)
    expect(hiddenNote(hidden)).toBe('7 more. Type more of the name.')
    expect(hiddenNote(0)).toBeNull()
  })
})

describe('the rail’s count line', () => {
  it('reads as it always has with ranked rows alone', () => {
    expect(railCount(24, 0, null, 'Whole season')).toBe('24 PLAYERS · WHOLE SEASON')
    expect(railCount(3, 0, 'BOS', 'Last 10 games')).toBe('3 PLAYERS · BOS · LAST 10 GAMES')
    expect(railCount(0, 0, null, 'Whole season')).toBe('0 PLAYERS · WHOLE SEASON')
  })

  it('never reads 0 over a list: it counts the rows found beyond the ranked ones', () => {
    expect(railCount(0, 5, null, 'Whole season')).toBe('5 PLAYERS · NOT RANKED')
    expect(railCount(0, 1, 'BOS', 'Whole season')).toBe('1 PLAYER · NOT RANKED')
    expect(railCount(2, 3, null, 'Whole season')).toBe('2 RANKED · 3 MORE')
  })

  it('stays short enough for one line of the rail', () => {
    // The rail's line holds about 38 characters beside the metric at 11 px mono; it is set to
    // truncate rather than wrap, and these never reach it.
    for (const line of [
      railCount(999, 0, 'BOS', 'Whole season'),
      railCount(0, 99, null, 'Whole season'),
      railCount(999, 99, null, 'Whole season')
    ]) {
      expect(line.length).toBeLessThanOrEqual(32)
    }
  })
})

describe('where a row of the search opens', () => {
  it('moves within the rail in the season on screen, and opens another season’s page', () => {
    expect(moreTarget({ id: '5142718', season: 2026 }, LEAGUES.ncaam, 2026)).toBeNull()
    expect(moreTarget({ id: '4432573', season: 2025 }, LEAGUES.ncaam, 2026)).toEqual({
      league: 'ncaam',
      screen: 'player',
      team: null,
      player: { id: '4432573', position: null },
      season: 2025
    })
  })
})

describe('the rail with no row', () => {
  it('says why: the name, the sample, or the filters when they are on', () => {
    expect(emptyRail('', null, false)).toBe('No qualified player in this range.')
    expect(emptyRail('', 'BOS', false)).toBe('No qualified BOS player in this range.')
    expect(emptyRail('flagg', 'BOS', false)).toBe('No player by that name.')
    expect(emptyRail('', 'BOS', true)).toBe('No qualified player passes the filters.')
    expect(emptyRail('flagg', null, true)).toBe('No player by that name passes the filters.')
  })
})

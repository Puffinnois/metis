import { describe, expect, it } from 'vitest'
import { gameSideThemes, pairOf } from '@/lib/stats/gameTheme'

const side = (
  code: string,
  primary: string | null,
  alternate: string | null = null
): { code: string; colours: { primary: string | null; alternate: string | null } } => ({
  code,
  colours: { primary, alternate }
})

describe('a game’s sides in their colours (T1907)', () => {
  it('reads a team’s colours where the read gives them, and none otherwise', () => {
    expect(pairOf({ primary: '#007A33', alternate: '#BA9653' })).toEqual({
      primary: '#007A33',
      alternate: '#BA9653'
    })
    expect(pairOf({})).toEqual({ primary: null, alternate: null })
    expect(pairOf(undefined)).toEqual({ primary: null, alternate: null })
  })

  it('keeps both teams’ own colours when they are far apart, and says nothing', () => {
    const t = gameSideThemes(
      side('BOS', '#007A33'),
      side('LAL', '#552583'),
      'nba',
      'light',
      'vivid'
    )
    expect(t.rule).toBe('none')
    expect(t.note).toBeNull()
    expect(t.title).toBeNull()
    expect(t.home['--team-hero-bg']).toBeTruthy()
    expect(t.shared['--h-team']).toBe(t.home['--team'])
    expect(t.shared['--a-team']).toBe(t.away['--team'])
  })

  it('moves the away side to its second colour when the first ones are close, and says so on hover', () => {
    const t = gameSideThemes(
      side('CHI', '#CE1141', '#000000'),
      side('HOU', '#CE1141', '#C4CED4'),
      'nba',
      'light',
      'vivid'
    )
    expect(t.rule).toBe('away-alternate')
    expect(t.title).toMatch(/^HOU in its second colour/)
    expect(t.note).toBeNull()
  })

  it('says it when the clash cannot be settled: Dallas at Memphis, two blues', () => {
    // Measured on the NBA's file (2025-26): both blues near, neither alternate parts them, and grey
    // is too near Memphis's blue for the away side to take it.
    const t = gameSideThemes(
      side('MEM', '#5d76a9', '#12173f'),
      side('DAL', '#0064b1', '#bbc4ca'),
      'nba',
      'light',
      'vivid'
    )
    expect(t.rule).toBe('unresolved')
    expect(t.note).toBe('Colours too close to tell apart: read the names')
    expect(t.title).toBeNull()
  })

  it('moves the away side to grey where that parts them: Memphis at Dallas', () => {
    const t = gameSideThemes(
      side('DAL', '#0064b1', '#bbc4ca'),
      side('MEM', '#5d76a9', '#12173f'),
      'nba',
      'light',
      'vivid'
    )
    expect(t.rule).toBe('away-neutral')
    expect(t.note).toBe('Colours too close: MEM in grey')
  })

  it('names the league’s colour, not the team’s, when the side without colours forces the move', () => {
    // A home side without colours is drawn in the NBA's red; an away side in a red near it moves to
    // its second colour, and the clash is with the league's colour, not with the home team's.
    const awayPairs: [string, string][] = [
      ['#CE1141', '#000000'],
      ['#CE1141', '#C4CED4'],
      ['#C8102E', '#FFFFFF'],
      ['#BA0C2F', '#041E42']
    ]
    let seen = 0
    for (const [primary, alternate] of awayPairs) {
      const t = gameSideThemes(
        side('HOM', null),
        side('AWY', primary, alternate),
        'nba',
        'light',
        'vivid'
      )
      if (t.rule !== 'away-alternate') continue
      seen++
      expect(t.title).toBe('AWY in its second colour: the first is too close to the league’s')
    }
    expect(seen).toBeGreaterThan(0)
    const u = gameSideThemes(
      side('HOM', '#CE1141', '#000000'),
      side('AWY', null),
      'nba',
      'light',
      'vivid'
    )
    if (u.rule === 'home-alternate') expect(u.title).toMatch(/too close to the league’s$/)
  })

  describe.each(['nba', 'wnba', 'ncaam', 'ncaaw'] as const)('in the %s', (league) => {
    const none = (code: string): ReturnType<typeof side> => side(code, null, null)

    it('says the colours are not loaded when neither team has its own, and never “second colour”', () => {
      const t = gameSideThemes(none('HOM'), none('AWY'), league, 'light', 'vivid')
      expect(t.rule).not.toMatch(/alternate/)
      expect(t.note).toMatch(/^No team colours loaded yet: /)
      expect(t.title).toBeNull()
    })

    it('says which side is in the league’s colours when one has none', () => {
      const t = gameSideThemes(
        side('HOM', '#007A33', '#BA9653'),
        none('AWY'),
        league,
        'dark',
        'vivid'
      )
      expect(t.note).toMatch(/^AWY (in the league’s colours: none loaded|in grey: no colours)/)
      // The rule may move the coloured team to its second colour, never the team without colours.
      expect(t.title ?? '').not.toMatch(/^AWY in its second colour/)
      const u = gameSideThemes(
        none('HOM'),
        side('AWY', '#552583', '#FDB927'),
        league,
        'grey',
        'vivid'
      )
      expect(u.note).toMatch(/^HOM in the league’s colours: none loaded/)
      expect(u.title ?? '').not.toMatch(/^HOM in its second colour/)
    })
  })
})

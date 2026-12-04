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

  it('says it when the clash cannot be settled with any colour', () => {
    const t = gameSideThemes(
      side('AAA', '#777777'),
      side('BBB', '#777777'),
      'nba',
      'dark',
      'subtle'
    )
    expect(['away-neutral', 'unresolved']).toContain(t.rule)
    expect(t.note).not.toBeNull()
  })

  it('says the colours are missing, not too close, when neither team has its own', () => {
    const none = { code: 'DUKE', colours: { primary: null, alternate: null } }
    const t = gameSideThemes({ ...none, code: 'FLA' }, none, 'ncaam', 'light', 'vivid')
    expect(t.rule).toBe('away-neutral')
    expect(t.note).toBe('No team colours loaded yet: DUKE in grey')
  })
})

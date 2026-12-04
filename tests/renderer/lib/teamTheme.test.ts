import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CLASH_DISTANCE,
  GRAPHIC_MIN,
  CACHE_SIZE,
  GROUNDS,
  HERO_NEAR,
  INTENSITIES,
  NEAR_BLACK,
  NEUTRAL,
  PAGE_INK_SHARE,
  TEXT_MIN,
  TINTS,
  accentDistance,
  cacheSizes,
  clearCaches,
  contrast,
  distance,
  gameColours,
  hexLab,
  mixLab,
  normalHex,
  oklchLab,
  resolvePair,
  teamTheme,
  type ColourPair
} from '@/lib/teamTheme'
import { LEAGUE_COLOURS, LEAGUE_IDS, type LeagueId } from '@shared/leagues'

const css = readFileSync(resolve('src/renderer/src/assets/main.css'), 'utf8')

/** The declarations of every rule whose selector is exactly `selector`, later ones last. */
function block(selector: string): Record<string, string> {
  const out: Record<string, string> = {}
  const start = `\n${selector} {`
  let at = css.indexOf(start)
  expect(at, selector).toBeGreaterThanOrEqual(0)
  while (at >= 0) {
    const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('\n}', at))
    for (const m of body.matchAll(/(--[\w-]+):\s*([^;]+);/g))
      out[m[1]] = m[2].trim().replace(/\s+/g, ' ')
    at = css.indexOf(start, at + 1)
  }
  return out
}

const hue = (hex: string): number => {
  const [, a, b] = hexLab(hex)
  return (Math.atan2(b, a) * 180) / Math.PI
}
const chroma = (hex: string): number => Math.hypot(hexLab(hex)[1], hexLab(hex)[2])
const hexOf = (value: string): string => value.replace('#', '')

const SPURS: ColourPair = { primary: '000000', alternate: 'c4ced4' }
const PACERS_GOLD: ColourPair = { primary: 'fdbb30', alternate: '002d62' }
const NUGGETS: ColourPair = { primary: '0e2240', alternate: 'fec524' }

describe('the tokens it mirrors', () => {
  it('measures the surfaces and inks main.css draws', () => {
    const names = {
      paper: '--paper',
      panel: '--panel',
      panel2: '--panel-2',
      line: '--line',
      fg: '--fg',
      fg2: '--fg-2',
      fg3: '--fg-3'
    }
    for (const [theme, selector] of [
      ['light', ':root'],
      ['grey', ":root[data-theme='grey']"],
      ['dark', '.dark']
    ] as const) {
      const b = block(selector)
      for (const [k, v] of Object.entries(names)) {
        const want = GROUNDS[theme][k as keyof typeof names]
        // A surface reads its untinted ground (`--base-*`), which a team's page tints from.
        const drawn = b[v]?.startsWith('var(--base-') ? b[b[v].slice(4, -1)] : b[v]
        expect(drawn, `${selector} ${v}`).toBe(`oklch(${want.join(' ')})`)
      }
    }
  })

  it('tints with the percentages main.css keeps per intensity and theme', () => {
    const read = (b: Record<string, string>): Record<string, number> => ({
      paper: parseFloat(b['--tint-paper']),
      panel: parseFloat(b['--tint-panel']),
      panel2: parseFloat(b['--tint-panel-2']),
      line: parseFloat(b['--tint-line'])
    })
    const none = read(block(':root'))
    for (const i of ['subtle', 'vivid'] as const) {
      expect(TINTS[i].light).toEqual(none)
      expect(TINTS[i].grey).toEqual(none)
      expect(TINTS[i].dark).toEqual(none)
    }
    expect(TINTS.immersive.light).toEqual(read(block(":root[data-intensity='immersive']")))
    // Grey has no tint rule of its own: the light one, keyed on the absence of `.dark`, reaches it.
    expect(TINTS.immersive.grey).toEqual(read(block(":root[data-intensity='immersive']")))
    expect(TINTS.immersive.dark).toEqual(read(block(":root.dark[data-intensity='immersive']")))
  })

  it('keeps the motion tokens of D58', () => {
    expect(block(':root')).toMatchObject({
      '--motion-fast': '100ms',
      '--motion-base': '160ms',
      '--motion-moderate': '240ms',
      '--motion-slow': '400ms',
      '--motion-chart': '600ms',
      '--motion-ease-out': 'cubic-bezier(0.2, 0, 0, 1)',
      '--press-scale': '0.97'
    })
    expect(block(":root[data-motion='off']")['--motion-base']).toBe('0ms')
    expect(block(":root[data-shine='off']")['--shine-gloss']).toBe('none')
  })

  it('keeps Grey’s gloss lower than Light’s, and off with the shine', () => {
    const alpha = (v: string): number => Number(v.match(/\/ ([\d.]+)\)/)?.[1])
    const grey = block(":root[data-theme='grey']:not([data-shine='off'])")
    expect(alpha(grey['--shine-gloss'])).toBe(0.28)
    expect(alpha(grey['--shine-gloss'])).toBeLessThan(alpha(block(':root')['--shine-gloss']))
  })
})

describe('the arithmetic', () => {
  it('reads six hex digits, with or without #, in either case', () => {
    expect(normalHex('#0C479D')).toBe('0c479d')
    expect(normalHex(' 00471b ')).toBe('00471b')
    expect(normalHex('red')).toBeNull()
    expect(normalHex('')).toBeNull()
    expect(normalHex(null)).toBeNull()
  })

  it('gives WCAG’s ratios', () => {
    expect(contrast(hexLab('ffffff'), hexLab('000000'))).toBeCloseTo(21, 1)
    // #767676 is the classic grey at 4.54:1 on white.
    expect(contrast(hexLab('767676'), hexLab('ffffff'))).toBeCloseTo(4.54, 2)
  })
})

describe('a team’s theme', () => {
  it('lifts a black team on the dark theme and edges its band with the second colour', () => {
    const t = teamTheme(SPURS, 'nba', 'dark')
    expect(t.measure.accent.k).toBeGreaterThan(0)
    expect(t.measure.accent.ratio).toBeGreaterThanOrEqual(GRAPHIC_MIN)
    expect(t.measure.hero.nearGround).toBe(true)
    expect(t.measure.hero.ratio).toBeGreaterThanOrEqual(HERO_NEAR)
    expect(t.vars['--team-hero-edge']).toBe(t.vars['--team-2'])
    expect(t.measure.fill.on).toBe('white')
    // On the light theme black is already far from the page: untouched.
    const light = teamTheme(SPURS, 'nba', 'light')
    expect(light.vars['--team']).toBe('#000000')
    expect(light.measure.hero.nearGround).toBe(false)
    expect(light.vars['--team-hero-edge']).toBe('transparent')
  })

  it('deepens a yellow team on the light theme and sets near-black on its fill', () => {
    const t = teamTheme(PACERS_GOLD, 'nba', 'light')
    expect(t.measure.accent.k).toBeGreaterThan(0)
    expect(t.measure.accent.ratio).toBeGreaterThanOrEqual(GRAPHIC_MIN)
    expect(t.measure.fill.on).toBe('near-black')
    expect(t.vars['--team-fill']).toBe('#fdbb30')
    expect(t.measure.fill.ratio).toBeGreaterThanOrEqual(TEXT_MIN)
  })

  it('lifts a navy on the dark theme, keeping its hue, and leaves it on the light one', () => {
    const t = teamTheme(NUGGETS, 'nba', 'dark')
    const lifted = hexOf(t.vars['--team'])
    expect(t.measure.accent.k).toBeGreaterThan(0)
    expect(Math.abs(hue(lifted) - hue('0e2240'))).toBeLessThan(4)
    // Lifting by lightness keeps the colour a blue; mixing with white would have greyed it.
    expect(chroma(lifted)).toBeGreaterThan(chroma('0e2240') * 0.9)
    expect(teamTheme(NUGGETS, 'nba', 'light').vars['--team']).toBe('#0e2240')
  })

  it('reads its ink at 4.5:1 and its second colour at 3:1', () => {
    for (const theme of ['light', 'dark'] as const) {
      const m = teamTheme(PACERS_GOLD, 'nba', theme).measure
      expect(m.ink.ratio).toBeGreaterThanOrEqual(TEXT_MIN)
      expect(m.second?.ratio).toBeGreaterThanOrEqual(GRAPHIC_MIN)
    }
  })

  it('moves a fill neither ink reads on the least step that lets one', () => {
    // A mid grey: white and near-black both under 4.5:1 on it as published.
    const t = teamTheme({ primary: '7a7a7a', alternate: null }, 'nba', 'light')
    expect(t.measure.fill.k).toBeGreaterThan(0)
    expect(t.measure.fill.ratio).toBeGreaterThanOrEqual(TEXT_MIN)
  })

  it('uses a single colour as its primary, and the league’s where it has none', () => {
    expect(resolvePair({ primary: null, alternate: 'FDB927' }, 'nba')).toEqual({
      primary: 'fdb927',
      alternate: null,
      source: 'single'
    })
    const none = resolvePair({ primary: null, alternate: 'not hex' }, 'ncaam')
    expect(none).toMatchObject({ primary: LEAGUE_COLOURS.ncaam.primary, source: 'league' })
    // A missing second colour is drawn in the neutral ink.
    expect(
      teamTheme({ primary: '0a6fb7', alternate: null }, 'ncaam', 'light').vars['--team-2']
    ).toBe('var(--fg-2)')
  })

  it('floods the hero in Vivid and Immersive, and keeps it neutral in Subtle', () => {
    expect(teamTheme(NUGGETS, 'nba', 'light', 'subtle').vars['--team-hero-bg']).toBe(
      'var(--team-panel)'
    )
    expect(teamTheme(NUGGETS, 'nba', 'light', 'vivid').vars['--team-hero-bg']).toBe(
      'var(--team-fill)'
    )
    expect(teamTheme(NUGGETS, 'nba', 'light', 'immersive').vars['--team-hero-fg']).toBe(
      'var(--on-team)'
    )
  })

  it('derives in CSS in oklab, never oklch, and tints each surface at its own lightness', () => {
    const t = teamTheme(NUGGETS, 'nba', 'dark', 'immersive')
    for (const v of Object.values(t.vars)) expect(v).not.toMatch(/in oklch/)
    expect(t.vars['--team-panel']).toMatch(
      /^color-mix\(in oklab, #[0-9a-f]{6} var\(--tint-panel\), var\(--base-panel\)\)$/
    )
    const tint = t.vars['--team-panel'].match(/#([0-9a-f]{6})/)?.[1] as string
    expect(hexLab(tint)[0]).toBeCloseTo(GROUNDS.dark.panel[0], 2)
  })
})

/** Distinct colour pairs of a real load, per league (`scripts/team-colours.mjs`, 2026-12-03). */
const real = JSON.parse(
  readFileSync(resolve('tests/fixtures/team-colours.json'), 'utf8')
) as Record<LeagueId, [string | null, string | null][]>

describe('a team’s theme on grey (T1911)', () => {
  it('leaves a black team as published: far from the grey page, its band not edged', () => {
    const t = teamTheme(SPURS, 'nba', 'grey')
    expect(t.vars['--team']).toBe('#000000')
    expect(t.measure.hero.nearGround).toBe(false)
    expect(t.vars['--team-hero-edge']).toBe('transparent')
    expect(t.measure.fill.on).toBe('white')
  })

  it('deepens a yellow team further than on light, since the ground is darker', () => {
    const grey = teamTheme(PACERS_GOLD, 'nba', 'grey')
    const light = teamTheme(PACERS_GOLD, 'nba', 'light')
    expect(grey.measure.accent.k).toBeGreaterThan(light.measure.accent.k)
    expect(grey.measure.ink.k).toBeGreaterThan(light.measure.ink.k)
    expect(grey.measure.accent.ratio).toBeGreaterThanOrEqual(GRAPHIC_MIN)
    expect(grey.measure.ink.ratio).toBeGreaterThanOrEqual(TEXT_MIN)
    // The published gold is within reach of the grey page, so the band is deepened to leave it and
    // edged with the navy; on light it stays as published.
    expect(light.vars['--team-fill']).toBe('#fdbb30')
    expect(grey.measure.hero.nearGround).toBe(true)
    expect(grey.vars['--team-fill']).not.toBe('#fdbb30')
    expect(grey.measure.hero.ratio).toBeGreaterThanOrEqual(HERO_NEAR)
    expect(grey.vars['--team-hero-edge']).toBe(grey.vars['--team-2'])
    expect(grey.measure.fill.on).toBe('near-black')
    expect(grey.measure.fill.ratio).toBeGreaterThanOrEqual(TEXT_MIN)
  })

  it('keeps a navy as published, its hue untouched', () => {
    const t = teamTheme(NUGGETS, 'nba', 'grey')
    expect(t.vars['--team']).toBe('#0e2240')
    expect(t.measure.accent.k).toBe(0)
    // Its second colour, a gold, is deepened to 3:1 on grey.
    expect(t.measure.second?.ratio).toBeGreaterThanOrEqual(GRAPHIC_MIN)
  })

  it('measures on grey’s own surfaces, at every intensity', () => {
    for (const intensity of INTENSITIES) {
      const m = teamTheme(PACERS_GOLD, 'nba', 'grey', intensity).measure
      expect(m.accent.ratio, intensity).toBeGreaterThanOrEqual(GRAPHIC_MIN)
      expect(m.ink.ratio, intensity).toBeGreaterThanOrEqual(TEXT_MIN)
      expect(Math.min(m.text.fg, m.text.fg2, m.text.fg3), intensity).toBeGreaterThanOrEqual(
        TEXT_MIN
      )
    }
    const t = teamTheme(NUGGETS, 'nba', 'grey', 'immersive')
    const tint = t.vars['--team-panel'].match(/#([0-9a-f]{6})/)?.[1] as string
    expect(hexLab(tint)[0]).toBeCloseTo(GROUNDS.grey.panel[0], 2)
  })

  it('keeps a result for each of the three themes apart', () => {
    clearCaches()
    const themes = (['light', 'grey', 'dark'] as const).map((t) =>
      teamTheme(PACERS_GOLD, 'nba', t, 'vivid')
    )
    expect(new Set(themes).size).toBe(3)
    expect(teamTheme(PACERS_GOLD, 'nba', 'grey', 'vivid')).toBe(themes[1])
    clearCaches()
  })

  it('takes the clash distance as the smallest over the three themes', () => {
    const a: ColourPair = { primary: 'fdbb30', alternate: null }
    const b: ColourPair = { primary: 'e56020', alternate: null }
    const each = (['light', 'grey', 'dark'] as const).map((t) =>
      distance(teamTheme(a, 'nba', t, 'subtle').accent, teamTheme(b, 'nba', t, 'subtle').accent)
    )
    expect(accentDistance(a, b, 'nba')).toBeCloseTo(Math.min(...each), 10)
  })
})

describe('every team of every league, from a real load (D56)', () => {
  it('holds the fixture for each league', () => {
    for (const l of LEAGUE_IDS) expect(real[l]?.length, l).toBeGreaterThan(10)
  })

  it.each(LEAGUE_IDS)(
    '%s: text 4.5:1 and graphics 3:1 in the three themes and every intensity',
    (l) => {
      const failures: string[] = []
      for (const [primary, alternate] of real[l])
        for (const theme of ['light', 'grey', 'dark'] as const)
          for (const intensity of INTENSITIES) {
            const m = teamTheme({ primary, alternate }, l, theme, intensity).measure
            const at = `${primary}/${alternate} ${theme} ${intensity}`
            if (m.accent.ratio < GRAPHIC_MIN) failures.push(`${at} accent ${m.accent.ratio}`)
            if (m.ink.ratio < TEXT_MIN) failures.push(`${at} ink ${m.ink.ratio}`)
            // The accent as drawn (the ink leaning toward the text colour), under --on-team-ink:
            // the tab, chip or mode that is on (T1906).
            if (m.ink.on < TEXT_MIN) failures.push(`${at} on ink ${m.ink.on}`)
            if (m.second && m.second.ratio < GRAPHIC_MIN) failures.push(`${at} second`)
            if (m.fill.ratio < TEXT_MIN) failures.push(`${at} on fill ${m.fill.ratio}`)
            if (m.hero.ratio < HERO_NEAR) failures.push(`${at} hero ${m.hero.ratio}`)
            // The inks keep what they have on the neutral surfaces (fg-3: 4.64:1 at the least).
            if (Math.min(m.text.fg, m.text.fg2, m.text.fg3) < TEXT_MIN) failures.push(`${at} text`)
          }
      expect(failures).toEqual([])
    }
  )
})

describe('the accent as a page draws it (T1906)', () => {
  it.each(LEAGUE_IDS)('%s: the ink on the drawn accent reads at 4.5:1 in the three themes', (l) => {
    const failures: string[] = []
    for (const [primary, alternate] of real[l])
      for (const theme of ['light', 'grey', 'dark'] as const) {
        const { vars } = teamTheme({ primary, alternate }, l, theme, 'vivid')
        // `--page-ink` in pages.css: the ink mixed toward the theme's text colour.
        const drawn = mixLab(
          hexLab(vars['--team-ink'].slice(1)),
          oklchLab(GROUNDS[theme].fg),
          PAGE_INK_SHARE
        )
        const on = vars['--on-team-ink'] === 'white' ? hexLab('ffffff') : oklchLab(NEAR_BLACK)
        const ratio = contrast(drawn, on)
        if (ratio < TEXT_MIN) failures.push(`${primary}/${alternate} ${theme} ${ratio.toFixed(2)}`)
      }
    expect(failures).toEqual([])
  })
})

describe('the accent as drawn under a league style (T1906)', () => {
  // With league styles on, the page's accent leans toward the league's text colour, not the theme's.
  const SELECTORS: Record<LeagueId, Record<'light' | 'grey' | 'dark', string>> = {
    nba: {
      light: ":root[data-league='nba']:not([data-league-styles='off'])",
      grey: ":root[data-theme='grey'][data-league]:not([data-league-styles='off'])",
      dark: ":root.dark[data-league='nba']:not([data-league-styles='off'])"
    },
    wnba: {
      light: ":root[data-league='wnba']:not([data-league-styles='off'])",
      grey: ":root[data-theme='grey'][data-league]:not([data-league-styles='off'])",
      dark: ":root.dark[data-league='wnba']:not([data-league-styles='off'])"
    },
    ncaam: {
      light:
        ":root:is([data-league='ncaam'], [data-league='ncaaw']):not([data-league-styles='off'])",
      grey: ":root[data-theme='grey'][data-league]:not([data-league-styles='off'])",
      dark: ":root.dark:is([data-league='ncaam'], [data-league='ncaaw']):not([data-league-styles='off'])"
    },
    ncaaw: {
      light:
        ":root:is([data-league='ncaam'], [data-league='ncaaw']):not([data-league-styles='off'])",
      grey: ":root[data-theme='grey'][data-league]:not([data-league-styles='off'])",
      dark: ":root.dark:is([data-league='ncaam'], [data-league='ncaaw']):not([data-league-styles='off'])"
    }
  }
  const lab = (css: string): ReturnType<typeof hexLab> => {
    if (css.startsWith('#')) return hexLab(css.slice(1))
    const [L, C, h] = css
      .replace(/^oklch\(|\)$/g, '')
      .split(/\s+/)
      .map(Number)
    return oklchLab([L, C, h])
  }

  it.each(LEAGUE_IDS)('%s: the ink on the accent reads at 4.5:1 in the three themes', (l) => {
    const failures: string[] = []
    for (const theme of ['light', 'grey', 'dark'] as const) {
      const fg = block(SELECTORS[l][theme])['--lg-fg']
      expect(fg, `${l} ${theme} --lg-fg`).toBeTruthy()
      for (const [primary, alternate] of real[l]) {
        const { vars } = teamTheme({ primary, alternate }, l, theme, 'vivid')
        const drawn = mixLab(hexLab(vars['--team-ink'].slice(1)), lab(fg), PAGE_INK_SHARE)
        const on = vars['--on-team-ink'] === 'white' ? hexLab('ffffff') : oklchLab(NEAR_BLACK)
        const ratio = contrast(drawn, on)
        if (ratio < TEXT_MIN) failures.push(`${primary}/${alternate} ${theme} ${ratio.toFixed(2)}`)
      }
    }
    expect(failures).toEqual([])
  })
})

describe('two teams on one screen', () => {
  it('keeps both sides’ colours when they are far apart', () => {
    const g = gameColours(
      { primary: '552583', alternate: 'fdb927' },
      { primary: '007a33', alternate: 'ba9653' },
      'nba'
    )
    expect(g.rule).toBe('none')
    expect(g.distance).toBeGreaterThanOrEqual(CLASH_DISTANCE)
  })

  it('gives the away side its alternate when the primaries are close', () => {
    // Two black primaries (Chicago and Miami in 2000-01 by ESPN's colours).
    const g = gameColours({ primary: '000000', alternate: 'ce1141' }, SPURS, 'nba')
    expect(g.rule).toBe('away-alternate')
    expect(g.away).toEqual({ primary: 'c4ced4', alternate: '000000' })
    expect(accentDistance(g.home, g.away, 'nba')).toBeGreaterThanOrEqual(CLASH_DISTANCE)
  })

  it('counts a pair close on the dark theme only as close: a navy and a black', () => {
    const navy: ColourPair = { primary: '0c2340', alternate: 'ffd520' }
    expect(accentDistance(navy, SPURS, 'nba')).toBeLessThan(CLASH_DISTANCE)
    expect(gameColours(navy, SPURS, 'nba').rule).toBe('away-alternate')
  })

  it('gives the home side its alternate when the away side has none that helps', () => {
    const g = gameColours(NUGGETS, { primary: '0c2340', alternate: null }, 'nba')
    expect(g.rule).toBe('home-alternate')
    expect(g.home).toEqual({ primary: 'fec524', alternate: '0e2240' })
  })

  it('draws the away side neutral when neither second colour helps, and says so when even that is close', () => {
    const redRed: ColourPair = { primary: 'c8102e', alternate: 'ce1141' }
    const g = gameColours(redRed, { primary: 'e01234', alternate: null }, 'nba')
    expect(g.rule).toBe('away-neutral')
    expect(g.away).toEqual(NEUTRAL)
    const blacks = gameColours(
      { primary: '000000', alternate: '111111' },
      { primary: '000000', alternate: null },
      'nba'
    )
    expect(blacks.rule).toBe('unresolved')
  })
})

describe('kept results', () => {
  it('works each theme and each pairing out once, whatever the case of its hex', () => {
    clearCaches()
    const spurs = { primary: 'C4CED4', alternate: '000000' }
    const first = teamTheme(spurs, 'nba', 'dark', 'vivid')
    expect(teamTheme({ primary: 'c4ced4', alternate: '000000' }, 'nba', 'dark', 'vivid')).toBe(
      first
    )
    expect(teamTheme(spurs, 'nba', 'light', 'vivid')).not.toBe(first)
    expect(Object.isFrozen(first.vars)).toBe(true)
    const game = gameColours(spurs, { primary: '0e2240', alternate: 'fec524' }, 'nba')
    expect(gameColours(spurs, { primary: '0E2240', alternate: 'FEC524' }, 'nba')).toBe(game)
    expect(cacheSizes().games).toBe(1)
  })

  it('holds no more than its cap, dropping the oldest first', () => {
    clearCaches()
    const grey = (i: number): string => i.toString(16).padStart(6, '0')
    const oldest = teamTheme({ primary: grey(0), alternate: null }, 'nba', 'light', 'subtle')
    for (let i = 1; i <= CACHE_SIZE; i++)
      teamTheme({ primary: grey(i), alternate: null }, 'nba', 'light', 'subtle')
    expect(cacheSizes().themes).toBe(CACHE_SIZE)
    expect(teamTheme({ primary: grey(0), alternate: null }, 'nba', 'light', 'subtle')).not.toBe(
      oldest
    )
    clearCaches()
  })
})

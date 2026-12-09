import Color from 'colorjs.io'
import { describe, expect, it } from 'vitest'
import { INTENSITY_CHOICES, THEMES } from '@shared/appearance'
import '@/assets/main.css'

/**
 * The tokens' contrast, read from the stylesheet as a browser resolves it (D58): each ink on each
 * ground, in every theme, colour intensity and league style. WCAG 2's ratios are the gate: 4.5:1 for
 * text and 3:1 for a graphic or a large figure. APCA is not asked for by WCAG 2 and gates nothing.
 */

const LEAGUES = [null, 'nba', 'wnba', 'ncaam', 'ncaaw'] as const
const GROUNDS = ['--paper', '--panel', '--panel-2'] as const
/** Inks that carry text at any size. */
const TEXT = [
  '--fg',
  '--fg-2',
  '--fg-3',
  '--cobalt',
  '--good',
  '--bad',
  '--warn',
  '--lg-second-ink'
] as const
/**
 * Marks, rules and large figures (26 px and up), held to the graphic's ratio. `--lg-accent-ink` is
 * the league's accent unfitted: it draws borders and washes, and `--cobalt` is its fitted form for
 * small text.
 */
const GRAPHIC = ['--fav', '--lg-accent-ink', '--lg-accent-figure'] as const

const TEXT_MIN = 4.5
const GRAPHIC_MIN = 3

/** A token's colour as the browser computes it, through a property that takes any colour. */
function resolved(probe: HTMLElement, token: string): Color {
  probe.style.color = 'var(' + token + ')'
  return new Color(getComputedStyle(probe).color)
}

function mark(theme: string, intensity: string, league: string | null): void {
  const root = document.documentElement
  root.dataset['theme'] = theme
  root.classList.toggle('dark', theme === 'dark')
  root.dataset['intensity'] = intensity
  // With no league the app draws its neutral style: league styles off.
  root.dataset['leagueStyles'] = league ? 'on' : 'off'
  if (league) root.dataset['league'] = league
  else delete root.dataset['league']
}

interface Reading {
  where: string
  ink: string
  ground: string
  ratio: number
}

function readAll(inks: readonly string[]): Reading[] {
  const probe = document.createElement('span')
  document.body.append(probe)
  const readings: Reading[] = []
  for (const theme of THEMES) {
    for (const intensity of INTENSITY_CHOICES) {
      for (const league of LEAGUES) {
        mark(theme, intensity, league)
        const where = [theme, intensity, league ?? 'no league style'].join(' / ')
        for (const ground of GROUNDS) {
          const under = resolved(probe, ground)
          for (const ink of inks) {
            const ratio = resolved(probe, ink).contrast(under, 'WCAG21')
            readings.push({ where, ink, ground, ratio })
          }
        }
      }
    }
  }
  probe.remove()
  return readings
}

const short = (r: Reading): string =>
  r.ink + ' on ' + r.ground + ' in ' + r.where + ': ' + r.ratio.toFixed(2)

describe('the tokens keep their contrast', () => {
  it('resolves every token to a colour', () => {
    mark('light', 'vivid', null)
    // An unknown token would compute to the inherited colour and read as a pass or a fail by chance.
    for (const token of [...GROUNDS, ...TEXT, ...GRAPHIC]) {
      const value = getComputedStyle(document.documentElement).getPropertyValue(token)
      expect(value.trim(), token).not.toBe('')
    }
  })

  it('text inks reach 4.5:1 on every ground', () => {
    const under = readAll(TEXT).filter((r) => r.ratio < TEXT_MIN)
    expect(under.map(short)).toEqual([])
  })

  it('marks and large figures reach 3:1 on every ground', () => {
    const under = readAll(GRAPHIC).filter((r) => r.ratio < GRAPHIC_MIN)
    expect(under.map(short)).toEqual([])
  })
})

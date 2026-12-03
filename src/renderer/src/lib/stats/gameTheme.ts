/**
 * A game's two sides in their teams' colours (T1907, D56): the clash rule picks the pair to draw, and
 * each side gets the tokens `teamTheme` makes for it, set on that side's own element. A team with no
 * colours of its own is drawn in its league's (D56); a clash no rule settles is said, not hidden.
 */
import { gameColours, teamTheme, type ColourPair, type Intensity } from '@/lib/teamTheme'
import type { LeagueId } from '@shared/leagues'

export type ClashRule = ReturnType<typeof gameColours>['rule']

export interface GameSideThemes {
  home: Record<string, string>
  away: Record<string, string>
  rule: ClashRule
  /** Both sides' accents, for what draws them together (the game flow's fills). */
  shared: Record<string, string>
  /** Said under the game's status when a side is not in its own colours: null when both are. */
  note: string | null
  /** The hover on the status: which side moved to its second colour, if one did. */
  title: string | null
}

const NO_COLOURS: ColourPair = { primary: null, alternate: null }

/**
 * A team's two colours, where the seasons read gives them (D56). Read loosely, so a team without the
 * fields, or a read that has not reached this screen, is a team with no colours.
 */
export function pairOf(team: object | null | undefined): ColourPair {
  if (!team) return NO_COLOURS
  const t = team as { primary?: unknown; alternate?: unknown }
  return {
    primary: typeof t.primary === 'string' ? t.primary : null,
    alternate: typeof t.alternate === 'string' ? t.alternate : null
  }
}

export function gameSideThemes(
  home: { code: string; colours: ColourPair },
  away: { code: string; colours: ColourPair },
  league: LeagueId,
  dark: boolean,
  intensity: Intensity
): GameSideThemes {
  const g = gameColours(home.colours, away.colours, league)
  const theme = dark ? 'dark' : 'light'
  const h = teamTheme(g.home, league, theme, intensity).vars
  const a = teamTheme(g.away, league, theme, intensity).vars
  return {
    home: h,
    away: a,
    rule: g.rule,
    shared: { '--h-team': h['--team'], '--a-team': a['--team'] },
    note:
      g.rule === 'away-neutral'
        ? `Colours too close: ${away.code} in grey`
        : g.rule === 'unresolved'
          ? 'Colours too close to tell apart: read the names'
          : null,
    title:
      g.rule === 'away-alternate'
        ? `${away.code} in its second colour: the first is too close to ${home.code}’s`
        : g.rule === 'home-alternate'
          ? `${home.code} in its second colour: the first is too close to ${away.code}’s`
          : null
  }
}

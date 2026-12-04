/**
 * A game's two sides in their teams' colours (T1907, D56): the clash rule picks the pair to draw, and
 * each side gets the tokens `teamTheme` makes for it, set on that side's own element. A team with no
 * colours of its own is drawn in its league's (D56); a clash no rule settles is said, not hidden.
 */
import { gameColours, normalHex, teamTheme, type ColourPair, type Intensity } from '@/lib/teamTheme'
import type { Theme } from '@shared/appearance'
import { LEAGUE_COLOURS, type LeagueId } from '@shared/leagues'
import type { StatsTeam } from '@shared/stats/types'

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

/** A team's two colours, as the seasons read gives them (D56): none where it has none. */
export function pairOf(
  team: Pick<StatsTeam, 'primary' | 'alternate'> | null | undefined
): ColourPair {
  return { primary: team?.primary ?? null, alternate: team?.alternate ?? null }
}

/** Whether a team has a colour of its own: a primary, or an alternate standing for both (D56). */
function hasColours(c: ColourPair): boolean {
  return Boolean(normalHex(c.primary) ?? normalHex(c.alternate))
}

/**
 * A side with no colours of its own is drawn in its league's first colour alone: the clash rule
 * then never moves it to the league's second colour and calls that the team's.
 */
function forClash(c: ColourPair, league: LeagueId): ColourPair {
  return hasColours(c) ? c : { primary: LEAGUE_COLOURS[league].primary, alternate: null }
}

export function gameSideThemes(
  home: { code: string; colours: ColourPair },
  away: { code: string; colours: ColourPair },
  league: LeagueId,
  theme: Theme,
  intensity: Intensity
): GameSideThemes {
  const g = gameColours(forClash(home.colours, league), forClash(away.colours, league), league)
  const h = teamTheme(g.home, league, theme, intensity).vars
  const a = teamTheme(g.away, league, theme, intensity).vars
  const homeOwn = hasColours(home.colours)
  const awayOwn = hasColours(away.colours)
  // What the rule did, said plainly; a side in its own second colour needs only the hover.
  const ruleNote =
    g.rule === 'away-neutral'
      ? `${away.code} in grey`
      : g.rule === 'unresolved'
        ? 'read the names'
        : null
  const missing = !homeOwn && !awayOwn ? null : !homeOwn ? home.code : !awayOwn ? away.code : null
  const note =
    !homeOwn && !awayOwn
      ? `No team colours loaded yet: ${ruleNote ?? 'read the names'}`
      : missing && missing === away.code && g.rule === 'away-neutral'
        ? `${away.code} in grey: no colours of its own loaded`
        : missing
          ? `${missing} in the league’s colours: none loaded${ruleNote ? `; ${ruleNote}` : ''}`
          : g.rule === 'away-neutral'
            ? `Colours too close: ${away.code} in grey`
            : g.rule === 'unresolved'
              ? 'Colours too close to tell apart: read the names'
              : null
  return {
    home: h,
    away: a,
    rule: g.rule,
    shared: { '--h-team': h['--team'], '--a-team': a['--team'] },
    note,
    // A side without colours of its own is drawn in the league's, so the clash is with those.
    title:
      g.rule === 'away-alternate'
        ? `${away.code} in its second colour: the first is too close to ${homeOwn ? `${home.code}’s` : 'the league’s'}`
        : g.rule === 'home-alternate'
          ? `${home.code} in its second colour: the first is too close to ${awayOwn ? `${away.code}’s` : 'the league’s'}`
          : null
  }
}

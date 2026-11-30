import type { MetricDef } from '../types'
import { metric, type Opts } from './define'

/**
 * Reference section 16's stints (audit entry 385): the times a player came onto the floor in a game
 * and how long they stayed, counted from the play by play (`derived/stints.ts`). Counts are summed and
 * the two lengths divided when read, so any group of games is exact. Times are stored in tenths of a
 * second, so 600 of them are a minute.
 */

const SOURCES = ["The NBA's play by play: the substitutions"]
/** The NBA's play by play starts in 1996-97. */
const FIRST = 1997

const RULE =
  'A stint is a stay on the floor: staying on over a break between periods is one, and going off and back in at the same moment is one.'
// Not the on-court words, which a college league rewrites to name the ten on the floor: stints read the
// substitutions, and the college note says what they cover.
const DERIVED = 'Counted from the play by play, not official.'

const base = (o: Opts): Opts => ({
  family: 'plays',
  kind: 'derived',
  sources: SOURCES,
  firstSeason: FIRST,
  built: 'player_stints',
  direction: 'neutral',
  categories: ['playing_time.games_minutes'],
  ...o
})

export const STINTS: MetricDef[] = [
  metric(
    'stint_n',
    'Stints',
    'Stints',
    `Times on the floor without coming off: the tip or the substitution in to the substitution out. ${RULE} ${DERIVED}`,
    base({
      value: '{stint_n}',
      sample: 'games',
      aggregation: 'sum',
      unit: 'count',
      decimals: 0
    })
  ),
  metric(
    'stint_avg',
    'Average stint',
    'AVG stint',
    `Minutes a stint: the time on the floor over the stints. ${RULE} ${DERIVED}`,
    base({
      value: '{stint_time} / 600.0 / nullif({stint_n}, 0)',
      sample: 'stint_n',
      minSample: 200,
      unit: 'minutes'
    })
  ),
  metric(
    'stint_longest',
    'Longest stint, per game',
    'Longest stint',
    `The longest stint of each game, averaged over the games with one, in minutes. ${RULE} ${DERIVED}`,
    base({
      value: '{stint_longest} / 600.0 / nullif({stint_games}, 0)',
      sample: 'stint_games',
      minSample: 40,
      unit: 'minutes'
    })
  )
]

/** What the stints' samples count, for a column's sample. */
export const STINT_SAMPLE_LABELS: Readonly<Record<string, string>> = {
  stint_n: 'stints',
  stint_games: 'games with a stint'
}

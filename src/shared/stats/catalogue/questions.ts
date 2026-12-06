import type { BoardMode, Entity } from '../types'

/**
 * The questions the jump box answers in plain words (D59, T1910): a written list, checked in beside
 * the catalogue and tested, never a model and never the network. Each names the board that answers
 * it, by metric, so the five it shows are that board's first five. A question is found by its own
 * words or by any of its phrases; one the list does not hold says so, and offers the search.
 */
export interface Question {
  id: string
  /** As a reader would ask it, and as the chip on the league home reads. */
  ask: string
  /**
   * Other ways to say it: phrases a reader types ("shot blocker", "rim protector"). Matching folds
   * case, accents and plurals, so "blocks shots" and "block shot" are one phrase.
   */
  words: readonly string[]
  /** The category (D52) it answers for: every category a league has holds at least one question. */
  category: string
  entity: Entity
  /**
   * The metrics that answer it, the first the league has taken: a league without the first (fouls
   * drawn from the published box scores in the NBA, from the plays elsewhere) reads the next.
   */
  metrics: readonly string[]
  /** How the board shows it: a count per game, as the home's boards do. Totals and rates read raw. */
  mode?: BoardMode
}

export const QUESTIONS: readonly Question[] = [
  {
    id: 'scorer',
    ask: 'Who scores the most?',
    words: ['scorer', 'top scorer', 'scoring leader', 'most points', 'points leader', 'buckets'],
    category: 'scoring',
    entity: 'player',
    metrics: ['pts'],
    mode: 'perGame'
  },
  {
    id: 'three',
    ask: 'Best shooter from three',
    words: [
      'three point shooter',
      'three point percentage',
      'shoots threes',
      'from deep',
      'long range',
      'from downtown',
      '3pt shooter',
      'best shooter'
    ],
    category: 'shooting',
    entity: 'player',
    metrics: ['fg3_pct']
  },
  {
    id: 'efficient',
    ask: 'Who scores most efficiently?',
    words: ['efficient scorer', 'efficient shooter', 'shooting efficiency', 'true shooting'],
    category: 'shooting',
    entity: 'player',
    metrics: ['ts_pct']
  },
  {
    id: 'blocks',
    ask: 'Who blocks the most shots?',
    words: ['blocks shots', 'shot blocker', 'rim protector', 'protects the rim', 'most blocks'],
    category: 'defense',
    entity: 'player',
    metrics: ['blk'],
    mode: 'perGame'
  },
  {
    id: 'steals',
    ask: 'Who steals the ball most?',
    words: ['steals', 'takes the ball', 'pickpocket', 'most steals', 'forces turnovers'],
    category: 'defense',
    entity: 'player',
    metrics: ['stl'],
    mode: 'perGame'
  },
  {
    id: 'rebounds',
    ask: 'Who rebounds the most?',
    words: ['rebounder', 'boards', 'most rebounds', 'crashes the glass', 'cleans the glass'],
    category: 'rebounding',
    entity: 'player',
    metrics: ['reb'],
    mode: 'perGame'
  },
  {
    id: 'passer',
    ask: 'Who passes best?',
    words: ['passer', 'playmaker', 'assists', 'most assists', 'dimes', 'sets up teammates'],
    category: 'playmaking',
    entity: 'player',
    metrics: ['ast'],
    mode: 'perGame'
  },
  {
    id: 'fouls-drawn',
    ask: 'Who draws the most fouls?',
    words: ['draws fouls', 'gets fouled', 'fouls drawn', 'gets to the line', 'draws contact'],
    category: 'fouls',
    entity: 'player',
    metrics: ['nba_pfd', 'pbp_fd'],
    mode: 'perGame'
  },
  {
    id: 'usage',
    ask: 'Who has the ball the most?',
    words: [
      'usage',
      'uses possessions',
      'ball dominant',
      'carries the offense',
      'most possessions'
    ],
    category: 'offense',
    entity: 'player',
    metrics: ['usg_pct']
  },
  {
    id: 'minutes',
    ask: 'Who plays the most minutes?',
    words: ['minutes', 'most minutes', 'plays the most', 'time on court', 'playing time'],
    category: 'playing_time',
    entity: 'player',
    metrics: ['min'],
    mode: 'perGame'
  },
  {
    id: 'double-doubles',
    ask: 'Who has the most double-doubles?',
    words: ['double doubles', 'double double'],
    category: 'impact',
    entity: 'player',
    metrics: ['dd2']
  },
  {
    id: 'win-shares',
    ask: 'Who adds the most wins?',
    words: ['win shares', 'most valuable', 'wins for their team', 'adds wins'],
    category: 'impact',
    entity: 'player',
    metrics: ['ws']
  },
  {
    id: 'fantasy',
    ask: 'Who scores the most fantasy points?',
    words: ['fantasy points', 'fantasy', 'fantasy scorer'],
    category: 'fantasy',
    entity: 'player',
    metrics: ['fp_nba'],
    mode: 'perGame'
  },
  {
    id: 'hustle',
    ask: 'Who recovers the most loose balls?',
    words: ['loose balls', 'hustle', 'dives for loose balls', 'hustle player'],
    category: 'hustle',
    entity: 'player',
    metrics: ['loose_balls'],
    mode: 'perGame'
  },
  {
    id: 'runs',
    ask: 'Who runs the most?',
    words: ['distance run', 'runs the most', 'covers the most ground', 'miles'],
    category: 'hustle',
    entity: 'player',
    metrics: ['dist_miles'],
    mode: 'perGame'
  },
  {
    id: 'isolation',
    ask: 'Who scores best in isolation?',
    words: ['isolation', 'iso scorer', 'one on one', 'isolation scorer'],
    category: 'play_types',
    entity: 'player',
    metrics: ['pt_iso_ppp']
  },
  {
    id: 'wins',
    ask: 'Which team wins the most?',
    words: ['wins the most', 'best record', 'win percentage', 'most wins', 'winningest team'],
    category: 'results',
    entity: 'team',
    metrics: ['team_win_pct']
  },
  {
    id: 'net-rating',
    ask: 'Which team outscores its opponents most?',
    words: ['net rating', 'point differential', 'outscores', 'margin'],
    category: 'results',
    entity: 'team',
    metrics: ['team_nrtg']
  },
  {
    id: 'title',
    ask: 'Who has the best title odds?',
    words: [
      'title odds',
      'championship odds',
      'win the title',
      'favourite to win',
      'favorite to win',
      'champion'
    ],
    category: 'predictive',
    entity: 'team',
    metrics: ['team_title_pct']
  }
]

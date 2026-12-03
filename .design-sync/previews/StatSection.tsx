import { StatSection } from 'metis-ui'

const stability = (reliability: 'high' | 'medium' | 'low' | null, yearToYear: number | null) => ({
  yearToYear,
  pairs: yearToYear === null ? 0 : 3412,
  splitHalf: yearToYear === null ? null : Math.min(0.97, yearToYear + 0.12),
  halfPairs: yearToYear === null ? 0 : 5120,
  prior: null,
  reliability,
  firstSeason: yearToYear === null ? null : 1997,
  lastSeason: yearToYear === null ? null : 2026,
  reason: yearToYear === null ? 'Fewer than 50 pairs of qualified seasons.' : null
})

const info = (
  id: string,
  short: string,
  label: string,
  level: 'high' | 'medium' | 'low' | null,
  over: Record<string, unknown> = {}
) => ({
  id,
  short,
  label,
  description: `${label}.`,
  family: 'traditional',
  entity: 'player',
  kind: 'recorded',
  aggregation: 'sum',
  unit: 'count',
  decimals: 1,
  direction: 'higher',
  sources: ['Box scores'],
  firstSeason: 1997,
  tier: 'core',
  grains: ['game', 'season'],
  sampleLabel: 'games',
  qualifyLabel: 'minutes',
  stability: stability(level, level === 'high' ? 0.78 : level === 'medium' ? 0.5 : level ? 0.29 : null),
  ...over
})

const line = (
  i: Record<string, unknown>,
  value: string,
  percentile: number | null,
  rank: string | null,
  over: Record<string, unknown> = {}
) => ({
  metric: i.id,
  label: i.label,
  value,
  percentile,
  rank,
  missing: null,
  title: '',
  info: i,
  ...over
})

const section = (s: unknown) => s as never
const width = { width: 520 } as const

export const Scoring = () => (
  <div style={width}>
    <StatSection
      section={section({
        title: 'Scoring',
        note: 'Per game · among 187 qualified guards',
        lines: [
          line(info('pts', 'PTS', 'Points', 'high'), '32.1', 99, '1st'),
          line(info('ts_pct', 'TS%', 'True shooting percentage', 'medium'), '63.7%', 93, '9th'),
          line(info('efg_pct', 'eFG%', 'Effective field-goal percentage', 'medium'), '56.9%', 78, '38th'),
          line(info('fg3_pct', '3P%', 'Three-point percentage', 'low'), '37.5%', 61, '71st'),
          line(info('ft_pct', 'FT%', 'Free-throw percentage', 'high'), '89.8%', 92, '14th'),
          line(info('fta_rate', 'FTr', 'Free-throw rate', 'high'), '0.412', 96, '6th')
        ]
      })}
    />
  </div>
)

export const WeakAndNeutralLines = () => (
  <div style={width}>
    <StatSection
      section={section({
        title: 'Creating',
        note: 'Per game · among 187 qualified guards',
        lines: [
          line(info('ast', 'AST', 'Assists', 'high'), '6.4', 84, '27th'),
          line(info('tov', 'TOV', 'Turnovers', 'high', { direction: 'lower' }), '2.4', 38, '112th'),
          line(info('tov_pct', 'TOV%', 'Turnover percentage', 'medium', { direction: 'lower' }), '8.9%', 81, '34th'),
          line(info('usg_pct', 'USG%', 'Usage percentage', 'high', { direction: 'neutral' }), '33.8%', 97, null),
          line(info('pot_ast', 'POT AST', 'Potential assists', 'medium'), '11.2', 12, '164th'),
          line(info('ast_to', 'AST/TO', 'Assist-to-turnover ratio', 'low'), '2.67', 55, '83rd')
        ]
      })}
    />
  </div>
)

export const MissingAndBelowTheSample = () => (
  <div style={width}>
    <StatSection
      section={section({
        title: 'Shot zones',
        note: 'Totals · 2025-26',
        lines: [
          line(info('shot_ra_fg_pct', 'RIM FG%', 'Restricted-area field-goal percentage', 'medium'), '68.4%', 88, '21st'),
          line(info('shot_mid_fg_pct', 'MID FG%', 'Mid-range field-goal percentage', 'low'), '51.2%', 95, '8th'),
          line(info('shot_c3_fg_pct', 'C3 FG%', 'Corner three-point percentage', 'low'), '42.9%', null, null),
          line(info('share_pts', 'PTS SH', 'Share of the team’s points', 'high', { unranked: true }), '27.6%', null, '1st'),
          line(info('def_rim_fg_pct', 'DFG% RIM', 'Field-goal percentage defended at the rim', null), '—', null, null, {
            missing: 'Tracked from 2013-14.'
          }),
          line(info('bpm', 'BPM', 'Box Plus/Minus', null), '—', null, null, {
            missing:
              "Not computed for the college leagues: Metis's BPM uses coefficients fitted on the NBA's seasons, which are not refitted on college basketball."
          })
        ]
      })}
    />
  </div>
)

export const Untitled = () => (
  <div style={width}>
    <StatSection
      section={section({
        title: '',
        lines: [
          line(info('reb', 'REB', 'Rebounds', 'high'), '12.6', 98, '3rd'),
          line(info('oreb', 'OREB', 'Offensive rebounds', 'high'), '2.9', 71, '29th'),
          line(info('dreb', 'DREB', 'Defensive rebounds', 'high'), '9.7', 100, '1st'),
          line(info('trb_pct', 'TRB%', 'Total rebound percentage', 'high'), '19.4%', 86, '13th')
        ]
      })}
    />
  </div>
)

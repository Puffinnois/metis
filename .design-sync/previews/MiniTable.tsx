import { MiniTable, ResultChip } from 'metis-ui'

const noop = (): void => undefined
// The app writes names in the text face inside the mono table (`font-sans text-[13px] font-medium`).
const SANS = "'Geist Variable', 'Segoe UI', system-ui, sans-serif"
const sans = { fontFamily: SANS, fontSize: 13, fontWeight: 500 } as const
const dim = { color: 'var(--fg-3)' } as const

const GAMES: [string, string, string, 'W' | 'L', string, string[]][] = [
  ['g1', 'Mar 28', 'vs DEN', 'W', '127–119', ['36:12', '38', '5', '9', '2', '1', '13–22']],
  ['g2', 'Mar 26', '@ LAC', 'W', '112–104', ['34:40', '31', '4', '7', '3', '0', '11–19']],
  ['g3', 'Mar 24', '@ SAC', 'L', '108–113', ['37:05', '27', '6', '5', '1', '2', '9–23']],
  ['g4', 'Mar 21', 'vs CHA', 'W', '141–106', ['27:31', '30', '3', '8', '2', '1', '11–15']],
  ['g5', 'Mar 19', 'vs PHI', 'W', '133–100', ['29:48', '26', '7', '6', '4', '0', '10–17']]
]

export const GameLog = () => (
  <div style={{ width: 720, paddingLeft: 8 }}>
    <MiniTable
      label="Game log"
      columns="64px 64px 78px repeat(7, minmax(44px, 1fr))"
      left={[1, 2]}
      head={['Date', 'Opp', 'Result', 'MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'FG']}
      rows={[
        ...GAMES.map(([key, date, opp, result, score, cells]) => ({
          key,
          title: `Open the game of ${date}`,
          onOpen: noop,
          cells: [
            <span key="d" style={{ fontFamily: SANS }}>
              {date}
            </span>,
            opp,
            <ResultChip key="r" result={result} score={score} />,
            ...cells
          ]
        })),
        {
          key: 'total',
          strong: true,
          cells: ['Per game', '', '4–1', '33:03', '30.4', '5.0', '7.0', '2.4', '0.8', '54–96']
        }
      ]}
    />
  </div>
)

const EAST: [string, string, string[]][] = [
  ['Cleveland Cavaliers', '1', ['53', '21', '.716', '—', '28–9', '25–12', '8–2', 'W4']],
  ['Boston Celtics', '2', ['54', '19', '.740', '0.5', '25–12', '29–7', '7–3', 'W2']],
  ['New York Knicks', '3', ['46', '27', '.630', '6.5', '25–12', '21–15', '6–4', 'L1']],
  ['Indiana Pacers', '4', ['43', '31', '.581', '10.0', '25–11', '18–20', '7–3', 'W1']],
  ['Milwaukee Bucks', '5', ['40', '33', '.548', '12.5', '23–13', '17–20', '4–6', 'L2']],
  ['Detroit Pistons', '6', ['41', '33', '.554', '12.0', '20–17', '21–16', '6–4', 'W1']]
]

export const Standings = () => (
  <div style={{ width: 760, paddingLeft: 8 }}>
    <MiniTable
      label="Eastern Conference standings"
      columns="28px minmax(180px, 1.6fr) repeat(8, minmax(48px, 1fr))"
      left={[1]}
      head={['#', 'Team', 'W', 'L', 'PCT', 'GB', 'Home', 'Road', 'L10', 'Strk']}
      rows={EAST.map(([name, rank, cells]) => ({
        key: name,
        title: `Open the ${name}`,
        onOpen: noop,
        cells: [
          <span key="r" style={dim}>
            {rank}
          </span>,
          <span key="n" style={sans}>
            {name}
          </span>,
          ...cells
        ]
      }))}
    />
  </div>
)

export const SeasonMissedWhole = () => (
  <div style={{ width: 560, paddingLeft: 8 }}>
    <MiniTable
      label="Career by season"
      columns="72px 48px repeat(5, minmax(48px, 1fr))"
      left={[1]}
      head={['Season', 'Team', 'G', 'MIN', 'PTS', 'REB', 'AST']}
      rows={[
        {
          key: '2023',
          spill: true,
          cells: [
            '2022-23',
            <span key="n" style={{ ...dim, fontFamily: SANS, whiteSpace: 'nowrap' }}>
              Did not play: out for the season with a foot injury.
            </span>
          ]
        },
        { key: '2024', cells: ['2023-24', 'OKC', '82', '29.4', '16.5', '7.9', '2.4'] },
        { key: '2025', cells: ['2024-25', 'OKC', '32', '27.4', '15.0', '8.0', '2.3'] },
        { key: '2026', cells: ['2025-26', 'OKC', '66', '30.1', '17.8', '8.6', '2.1'] },
        {
          key: 'career',
          strong: true,
          cells: ['Career', '', '180', '29.3', '16.7', '8.2', '2.3']
        }
      ]}
    />
  </div>
)

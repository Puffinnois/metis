import { SplitTables } from 'metis-ui'

const head = ['MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'TOV', 'FG%', '3P%', 'FT%', 'TS%', '+/−']

// The Splits tab stacks its tables 24 px apart, in a page about this wide.
const page = { display: 'flex', flexDirection: 'column', gap: 24, width: '100%', maxWidth: 1010, paddingLeft: 8, boxSizing: 'border-box' } as const

export const HomeAndRoadWinsAndLosses = () => (
  <div style={page}>
    <SplitTables
      head={head}
      groups={[
        {
          title: 'Home and road',
          rows: [
            { key: 'home', label: 'Home', games: '35', cells: ['33.6', '33.4', '5.3', '6.6', '1.9', '1.1', '2.3', '53.1%', '39.2%', '90.4%', '64.9%', '+14.2'] },
            { key: 'road', label: 'Road', games: '33', cells: ['34.8', '30.7', '4.7', '6.2', '1.5', '0.9', '2.5', '50.6%', '35.6%', '89.1%', '62.4%', '+9.8'] }
          ]
        },
        {
          title: 'Wins and losses',
          rows: [
            { key: 'win', label: 'Wins', games: '56', cells: ['33.2', '32.6', '5.1', '6.7', '1.8', '1.0', '2.2', '53.4%', '38.8%', '90.1%', '65.2%', '+16.9'] },
            { key: 'loss', label: 'Losses', games: '12', cells: ['38.4', '29.9', '4.6', '5.2', '1.3', '0.9', '3.2', '45.9%', '32.1%', '88.6%', '57.8%', '−10.3'] }
          ]
        }
      ]}
    />
  </div>
)

export const FromThePlayByPlay = () => (
  <div style={page}>
    <SplitTables
      head={head}
      groups={[
        {
          title: 'Clutch',
          note: 'The last five minutes of a game within five points, counted from the play by play.',
          rows: [
            { key: 'clutch', label: 'Clutch', games: '27', cells: ['3.4', '4.1', '0.5', '0.6', '0.2', '0.1', '0.3', '49.2%', '33.3%', '91.7%', '63.0%', '+1.6'] },
            { key: 'rest', label: 'Not clutch', games: '68', cells: ['32.8', '30.5', '4.8', '6.2', '1.6', '1.0', '2.3', '52.1%', '37.9%', '89.5%', '63.8%', '+10.5'] }
          ]
        },
        {
          title: 'By quarter',
          rows: [
            { key: 'q1', label: '1st quarter', games: '68', cells: ['9.8', '9.6', '1.4', '1.9', '0.5', '0.3', '0.6', '54.0%', '40.1%', '90.2%', '66.1%', '+3.9'] },
            { key: 'q2', label: '2nd quarter', games: '68', cells: ['7.1', '6.4', '1.1', '1.4', '0.4', '0.2', '0.6', '50.3%', '35.0%', '88.9%', '61.7%', '+2.2'] },
            { key: 'q3', label: '3rd quarter', games: '68', cells: ['10.4', '10.2', '1.5', '2.0', '0.5', '0.3', '0.7', '52.8%', '38.6%', '90.8%', '64.5%', '+4.4'] },
            { key: 'q4', label: '4th quarter', games: '59', cells: ['7.6', '6.8', '1.1', '1.3', '0.3', '0.2', '0.6', '49.5%', '34.2%', '89.0%', '61.9%', '+1.7'] }
          ]
        }
      ]}
    />
  </div>
)

export const ByOpponent = () => (
  <div style={page}>
    <SplitTables
      head={head}
      groups={[
        {
          title: 'By opponent',
          rows: [
            { key: 'DEN', team: '1610612743', label: 'Denver Nuggets', games: '4', cells: ['36.9', '35.3', '5.5', '7.0', '2.0', '1.3', '2.8', '54.2%', '41.7%', '92.3%', '66.8%', '+6.5'] },
            { key: 'HOU', team: '1610612745', label: 'Houston Rockets', games: '4', cells: ['35.1', '29.5', '4.3', '5.8', '1.8', '0.5', '3.0', '47.4%', '31.0%', '87.5%', '59.6%', '+2.3'] },
            { key: 'LAL', team: '1610612747', label: 'Los Angeles Lakers', games: '3', cells: ['34.2', '33.0', '6.0', '6.3', '1.3', '1.0', '2.0', '55.0%', '38.9%', '93.8%', '67.4%', '+11.7'] },
            { key: 'MIN', team: '1610612750', label: 'Minnesota Timberwolves', games: '4', cells: ['35.8', '31.8', '4.5', '6.5', '2.3', '0.8', '2.5', '50.6%', '36.4%', '88.9%', '62.9%', '+5.0'] },
            { key: 'SAS', team: '1610612759', label: 'San Antonio Spurs', games: '3', cells: ['31.0', '28.7', '5.0', '8.0', '1.7', '1.3', '1.7', '52.7%', '40.0%', '90.0%', '64.3%', '+13.3'] }
          ]
        }
      ]}
    />
  </div>
)

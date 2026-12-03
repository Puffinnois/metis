import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow
} from 'metis-ui'

const rows = [
  ['Shai Gilgeous-Alexander', 'OKC', '32.7', '6.4', '5.0'],
  ['Giannis Antetokounmpo', 'MIL', '30.4', '6.5', '11.9'],
  ['Nikola Jokić', 'DEN', '29.6', '10.2', '12.7'],
  ['Luka Dončić', 'LAL', '28.2', '7.7', '8.2']
]
const num = { textAlign: 'right', fontVariantNumeric: 'tabular-nums' } as const

export const Scoring = () => (
  <Table>
    <TableCaption>Points per game, 2024-25 regular season.</TableCaption>
    <TableHeader>
      <TableRow>
        <TableHead>Player</TableHead>
        <TableHead>Team</TableHead>
        <TableHead style={num}>PTS</TableHead>
        <TableHead style={num}>AST</TableHead>
        <TableHead style={num}>REB</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {rows.map(([name, team, pts, ast, reb], i) => (
        <TableRow key={name} data-state={i === 2 ? 'selected' : undefined}>
          <TableCell style={{ fontWeight: 500 }}>{name}</TableCell>
          <TableCell>{team}</TableCell>
          <TableCell style={num}>{pts}</TableCell>
          <TableCell style={num}>{ast}</TableCell>
          <TableCell style={num}>{reb}</TableCell>
        </TableRow>
      ))}
    </TableBody>
    <TableFooter>
      <TableRow>
        <TableCell colSpan={2}>Average of the four</TableCell>
        <TableCell style={num}>30.2</TableCell>
        <TableCell style={num}>7.7</TableCell>
        <TableCell style={num}>9.5</TableCell>
      </TableRow>
    </TableFooter>
  </Table>
)

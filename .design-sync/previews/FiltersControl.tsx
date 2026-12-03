import { useState } from 'react'
import { FiltersControl } from 'metis-ui'

const item = (kind: string, id: string, label: string, group: string, more: object = {}): object => ({
  kind,
  id,
  label,
  group,
  byline: null,
  subgroup: null,
  description: label,
  type: 'number',
  unit: null,
  values: null,
  reason: null,
  ...more
})

const items = [
  item('attribute', 'age', 'Age', 'Born', { unit: 'years' }),
  item('attribute', 'birthCountry', 'Birth country', 'Born', { type: 'text' }),
  item('attribute', 'height', 'Height', 'Size', { unit: 'inches' }),
  item('attribute', 'draftYear', 'Draft year', 'Draft'),
  item('attribute', 'undrafted', 'Undrafted', 'Draft', { type: 'flag' }),
  item('attribute', 'conference', 'Conference', 'Team', { type: 'enum', values: ['east', 'west'] }),
  item('metric', 'pts', 'Points', 'Scoring › Points'),
  item('metric', 'fg3_pct', '3P%', 'Shooting › Threes', { unit: 'pct' }),
  item('metric', 'ast', 'Assists', 'Playmaking › Passing'),
  item('metric', 'min', 'Minutes', 'Playing time › Minutes')
]

const byId = new Map(
  [
    { id: 'pts', label: 'Points', aggregation: 'sum', decimals: 0, unit: 'count' },
    { id: 'fg3_pct', label: '3P%', aggregation: 'ratio', decimals: 1, unit: 'pct' },
    { id: 'ast', label: 'Assists', aggregation: 'sum', decimals: 0, unit: 'count' },
    { id: 'min', label: 'Minutes', aggregation: 'sum', decimals: 0, unit: 'count' }
  ].map((m) => [m.id, m])
)

function Control({ start }: { start: object[] }) {
  const [filters, setFilters] = useState(start)
  return (
    <FiltersControl
      items={items}
      filters={filters}
      byId={byId}
      mode="perGame"
      seasons={[2026]}
      align="start"
      onChange={setFilters}
    />
  )
}

export const NoFilters = () => <Control start={[]} />

// The count is of the finished conditions: three of these four.
export const WithFilters = () => (
  <Control
    start={[
      { attribute: 'age', op: 'atMost', value: 25 },
      { metric: 'pts', op: 'atLeast', value: 20 },
      { metric: 'fg3_pct', op: 'atLeast', value: 0.38 },
      { attribute: 'height', op: 'atLeast' }
    ]}
  />
)

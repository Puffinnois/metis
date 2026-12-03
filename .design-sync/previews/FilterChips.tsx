import { useState } from 'react'
import { FilterChips } from 'metis-ui'

const attribute = (
  id: string,
  label: string,
  group: string,
  type: string,
  more: object = {}
): object => ({
  kind: 'attribute',
  id,
  label,
  group,
  byline: null,
  subgroup: null,
  description: label,
  type,
  unit: null,
  values: null,
  reason: null,
  ...more
})

const metric = (id: string, label: string, group: string, more: object = {}): object => ({
  kind: 'metric',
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
  attribute('age', 'Age', 'Born', 'number', { unit: 'years' }),
  attribute('birthCountry', 'Birth country', 'Born', 'text'),
  attribute('height', 'Height', 'Size', 'number', { unit: 'inches' }),
  attribute('undrafted', 'Undrafted', 'Draft', 'flag'),
  attribute('conference', 'Conference', 'Team', 'enum', { values: ['east', 'west'] }),
  attribute('class', 'Class', 'Team', 'enum', {
    values: ['Freshman', 'Sophomore', 'Junior', 'Senior'],
    reason: 'College leagues only'
  }),
  metric('pts', 'Points', 'Scoring › Points'),
  metric('fg3_pct', '3P%', 'Shooting › Threes', { unit: 'pct' }),
  metric('min', 'Minutes', 'Playing time › Minutes')
]

// What the chips read of a metric: whether the board's mode rescales it.
const byId = new Map(
  [
    { id: 'pts', label: 'Points', aggregation: 'sum', decimals: 0, unit: 'count' },
    { id: 'fg3_pct', label: '3P%', aggregation: 'ratio', decimals: 1, unit: 'pct' },
    { id: 'min', label: 'Minutes', aggregation: 'sum', decimals: 0, unit: 'count' }
  ].map((m) => [m.id, m])
)

function Chips({ start, mode = 'raw' }: { start: object[]; mode?: string }) {
  const [filters, setFilters] = useState(start)
  return (
    <div style={{ width: 640 }}>
      <FilterChips
        filters={filters}
        items={items}
        byId={byId}
        mode={mode}
        onChange={setFilters}
      />
    </div>
  )
}

export const WhoTheyAre = () => (
  <Chips
    start={[
      { attribute: 'age', op: 'atMost', value: 25 },
      { attribute: 'height', op: 'between', value: [78, 82] },
      { attribute: 'birthCountry', op: 'anyOf', value: ['France', 'Serbia', 'Slovenia'] },
      { attribute: 'undrafted', op: 'is' }
    ]}
  />
)

export const WhatTheyDid = () => (
  <Chips
    mode="perGame"
    start={[
      { metric: 'pts', op: 'atLeast', value: 20 },
      { metric: 'fg3_pct', op: 'atLeast', value: 0.38 },
      { metric: 'min', op: 'between', value: [28, 36] },
      { attribute: 'conference', op: 'anyOf', value: ['west'] }
    ]}
  />
)

// A condition with no value yet is dashed and says so.
export const Unfinished = () => (
  <Chips
    start={[
      { metric: 'pts', op: 'atLeast', value: 1500 },
      { attribute: 'birthCountry', op: 'anyOf' },
      { attribute: 'height', op: 'atLeast' }
    ]}
  />
)

// A condition a saved view carries from a league that has the attribute: kept, dashed, not applied.
export const NotInThisLeague = () => (
  <Chips
    start={[
      { attribute: 'age', op: 'atMost', value: 22 },
      { attribute: 'class', op: 'anyOf', value: ['Freshman', 'Sophomore'] }
    ]}
  />
)

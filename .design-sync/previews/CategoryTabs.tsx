import { useState } from 'react'
import { CategoryTabs } from 'metis-ui'

const categories = [
  { id: 'offense', label: 'Offense' },
  { id: 'defense', label: 'Defense' },
  { id: 'scoring', label: 'Scoring' },
  { id: 'shooting', label: 'Shooting' },
  { id: 'playmaking', label: 'Playmaking' },
  { id: 'rebounding', label: 'Rebounding' },
  { id: 'fouls', label: 'Fouls' },
  { id: 'hustle', label: 'Hustle and movement' },
  { id: 'play_types', label: 'Play types' },
  { id: 'impact', label: 'Impact' },
  { id: 'playing_time', label: 'Playing time' }
]

// The board draws its tabs on a hairline, as here.
function Tabs({
  start,
  width,
  ...rest
}: {
  start: string
  width: number
  categories?: { id: string; label: string }[]
  withOverview?: boolean
  label?: string
}) {
  const [value, setValue] = useState(start)
  return (
    <div style={{ width, borderBottom: '1px solid var(--line)' }}>
      <CategoryTabs categories={categories} value={value} onChange={setValue} {...rest} />
    </div>
  )
}

export const Overview = () => <Tabs start="" width={900} />

export const CategoryPicked = () => <Tabs start="shooting" width={900} />

// A player's page keeps Overview in its own tab row above, so the categories stand alone.
export const WithoutOverview = () => (
  <Tabs
    start="scoring"
    width={560}
    withOverview={false}
    label="Stat categories"
    categories={categories.slice(2, 7)}
  />
)

export const NarrowWindow = () => <Tabs start="rebounding" width={420} />

import { useState } from 'react'
import { ViewChips } from 'metis-ui'

const ids = (n: number, stem: string): string[] => Array.from({ length: n }, (_, i) => `${stem}_${i}`)

// Shooting's presets on the Players board.
const shooting = [
  { key: 'key', label: 'Key', metrics: ids(12, 'key') },
  { key: 'shooting.overall', label: 'Overall', metrics: ids(18, 'fg') },
  { key: 'shooting.threes', label: 'Threes', metrics: ids(22, 'fg3') },
  { key: 'shooting.rim', label: 'At the rim', metrics: ids(14, 'rim') },
  { key: 'shooting.midrange', label: 'Mid-range', metrics: ids(16, 'mid') },
  { key: 'shooting.free_throws', label: 'Free throws', metrics: ids(9, 'ft') },
  { key: 'shooting.zones', label: 'By zone', metrics: ids(35, 'zone') }
]

// Offense is an umbrella: a heading over 40 metrics opens its sub-groups on a second line.
const offense = [
  { key: 'key', label: 'Key', metrics: ids(14, 'key') },
  { key: 'offense.scoring', label: 'Scoring', metrics: ids(31, 'pts') },
  {
    key: 'offense.shooting',
    label: 'Shooting',
    metrics: ids(40, 'sh'),
    children: [
      { key: 'shooting.overall', label: 'Overall', metrics: ids(18, 'fg') },
      { key: 'shooting.threes', label: 'Threes', metrics: ids(22, 'fg3') },
      { key: 'shooting.rim', label: 'At the rim', metrics: ids(14, 'rim') },
      { key: 'shooting.midrange', label: 'Mid-range', metrics: ids(16, 'mid') },
      { key: 'shooting.free_throws', label: 'Free throws', metrics: ids(9, 'ft') }
    ]
  },
  { key: 'offense.playmaking', label: 'Playmaking', metrics: ids(27, 'ast') },
  { key: 'offense.rebounding', label: 'Offensive rebounding', metrics: ids(11, 'oreb') }
]

function Chips({
  views,
  start,
  startParent = null,
  custom = false
}: {
  views: typeof offense
  start: string | null
  startParent?: string | null
  custom?: boolean
}) {
  const [picked, setPicked] = useState({ active: start, parent: startParent })
  const pick = (key: string): void => {
    const top = views.find((v) => v.key === key)
    if (top?.children) setPicked({ active: top.children[0].key, parent: key })
    else if (top) setPicked({ active: key, parent: null })
    else setPicked((p) => ({ active: key, parent: p.parent }))
  }
  return (
    <div style={{ width: 620 }}>
      <ViewChips
        views={views}
        active={picked.active}
        parent={picked.parent}
        custom={custom}
        onPick={pick}
      />
    </div>
  )
}

export const KeyView = () => <Chips views={shooting} start="key" />

export const PresetPicked = () => <Chips views={shooting} start="shooting.threes" />

export const UmbrellaWithSubGroups = () => (
  <Chips views={offense} start="shooting.threes" startParent="offense.shooting" />
)

export const YourColumns = () => <Chips views={shooting} start="shooting.threes" custom />

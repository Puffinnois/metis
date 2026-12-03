import { useState } from 'react'
import { CheckToggle } from 'metis-ui'

const row = { display: 'flex', alignItems: 'center', gap: 8 } as const

export const On = () => {
  const [on, setOn] = useState(true)
  return (
    <div style={row}>
      <CheckToggle on={on} onChange={setOn}>
        Qualified only
      </CheckToggle>
    </div>
  )
}

export const Off = () => {
  const [on, setOn] = useState(false)
  return (
    <div style={row}>
      <CheckToggle
        on={on}
        onChange={setOn}
        title="Only your favourites; the axes and the means stay the whole field's"
      >
        Favourites
      </CheckToggle>
    </div>
  )
}

export const ChartFilters = () => {
  const [qualified, setQualified] = useState(true)
  const [favourites, setFavourites] = useState(false)
  const [labels, setLabels] = useState(true)
  return (
    <div style={row}>
      <CheckToggle on={qualified} onChange={setQualified}>
        Qualified only
      </CheckToggle>
      <CheckToggle on={favourites} onChange={setFavourites}>
        Favourites
      </CheckToggle>
      <CheckToggle on={labels} onChange={setLabels}>
        Labels
      </CheckToggle>
    </div>
  )
}

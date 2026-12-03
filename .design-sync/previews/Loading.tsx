import { Loading } from 'metis-ui'

export const Waiting = () => (
  <div style={{ width: 420 }}>
    <Loading />
  </div>
)

export const Failed = () => (
  <div style={{ width: 420 }}>
    <Loading error="The NBA data has not been downloaded yet." />
  </div>
)

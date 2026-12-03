import { UpdatePill } from 'metis-ui'

const open = (): void => {}

export const Available = () => (
  <UpdatePill state={{ status: 'available', version: '1.5.0', notes: null }} onOpen={open} />
)

export const Downloading = () => (
  <UpdatePill
    state={{ status: 'downloading', version: '1.5.0', notes: null, percent: 42 }}
    onOpen={open}
  />
)

export const Ready = () => (
  <UpdatePill state={{ status: 'ready', version: '1.5.0', notes: null }} onOpen={open} />
)

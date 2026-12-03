import { UpdateDialog } from 'metis-ui'

const notes =
  '<h2>What is new</h2><ul><li>Z-scores as a display mode.</li><li>Relative rates in signed points.</li><li>A player&#39;s stints in a game.</li></ul>'
const keep = (): void => {}

export const Downloading = () => (
  <UpdateDialog
    open
    onOpenChange={keep}
    currentVersion="1.4.0"
    state={{ status: 'downloading', version: '1.5.0', notes, percent: 42 }}
  />
)

export const ReadyToInstall = () => (
  <UpdateDialog
    open
    onOpenChange={keep}
    currentVersion="1.4.0"
    state={{ status: 'ready', version: '1.5.0', notes }}
  />
)

export const NoReleaseNotes = () => (
  <UpdateDialog
    open
    onOpenChange={keep}
    currentVersion="1.4.0"
    state={{ status: 'available', version: '1.5.0', notes: null }}
  />
)

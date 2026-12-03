import { useState } from 'react'
import { FirstRunLeagues } from 'metis-ui'

// The dialog reads `api.leagues.downloads()` once when it mounts and draws nothing until it answers.
// The call takes no argument, so each story gives the stand-in bridge its own answer just before the
// dialog mounts (a card in single mode, and a capture, mount one story at a time).
const bridge = (window as any).api

const GB = 1024 ** 3

// What a clean profile answers: nothing chosen, no file, and the room each first load needs.
const cleanProfile = (freeBytes: number | null) => ({
  decided: false,
  leagues: [
    { league: 'nba', roomNeeded: 6 * GB },
    { league: 'wnba', roomNeeded: 1 * GB },
    { league: 'ncaam', roomNeeded: 6 * GB },
    { league: 'ncaaw', roomNeeded: 6 * GB }
  ].map((l) => ({ ...l, on: false, hasFile: false, fileBytes: 0, hasData: false })),
  freeBytes
})

function FirstRun({ freeBytes }: { freeBytes: number | null }) {
  useState(() => {
    bridge.leagues.downloads = async () => cleanProfile(freeBytes)
  })
  return <FirstRunLeagues />
}

/** A clean profile with room for every league: the NBA is ticked, the others are offered. */
export const CleanProfile = () => <FirstRun freeBytes={212.4 * GB} />

/** Too little free space for the NBA's first load: the rows say so, and Download is off. */
export const NotEnoughDiskSpace = () => <FirstRun freeBytes={4.2 * GB} />

/** The system will not say how much is free: no free-space line, and nothing is refused. */
export const FreeSpaceUnknown = () => <FirstRun freeBytes={null} />

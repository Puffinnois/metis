import { useEffect, useRef } from 'react'
import { ShotChart } from 'metis-ui'

// The chart reads its shots through the app's bridge (`api.stats.shots`). The stand-in bridge holds
// no data, so this file answers that one call, by the id the request names; an id it does not know
// is left unanswered and the chart stays in its wait.

// A fixed sequence, so every capture draws the same shots.
const sequence = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

type Zone = 'ra' | 'paint' | 'mid' | 'c3l' | 'c3r' | 'atb3'
const ZONES: Zone[] = ['ra', 'paint', 'mid', 'c3l', 'c3r', 'atb3']

// The league's regular-season rate in each zone, about what 2025-26 gave.
const LEAGUE: Record<Zone, number> = {
  ra: 0.662,
  paint: 0.438,
  mid: 0.412,
  c3l: 0.389,
  c3r: 0.392,
  atb3: 0.354
}

// A point of a zone, in the NBA's frame: tenths of a foot from the basket.
function pointIn(zone: Zone, next: () => number): { x: number; y: number } {
  for (;;) {
    if (zone === 'ra') {
      const r = 40 * Math.sqrt(next())
      const a = Math.PI * next()
      return { x: r * Math.cos(a), y: r * Math.sin(a) }
    }
    if (zone === 'paint') {
      const x = -80 + 160 * next()
      const y = -20 + 162 * next()
      if (Math.hypot(x, y) > 42) return { x, y }
    } else if (zone === 'mid') {
      const r = 85 + 148 * next()
      const a = Math.PI * next()
      const x = r * Math.cos(a)
      const y = r * Math.sin(a) - 20 * next()
      if (Math.abs(x) < 216 && !(Math.abs(x) <= 80 && y <= 142.5)) return { x, y }
    } else if (zone === 'c3l' || zone === 'c3r') {
      const x = 223 + 22 * next()
      return { x: zone === 'c3l' ? -x : x, y: -40 + 130 * next() }
    } else {
      const r = 242 + 55 * next() * next()
      const a = Math.PI * (0.13 + 0.74 * next())
      const y = r * Math.sin(a)
      const x = r * Math.cos(a)
      if (y > 94 && Math.abs(x) < 246) return { x, y }
    }
  }
}

// `count` shots spread over the zones by `mix`, each made at the zone's `rate`.
function chart(seed: number, count: number, mix: Record<Zone, number>, rate: Record<Zone, number>) {
  const next = sequence(seed)
  const whole = ZONES.reduce((n, z) => n + mix[z], 0)
  const shots = Array.from({ length: count }, () => {
    let pick = next() * whole
    const zone = ZONES.find((z) => (pick -= mix[z]) < 0) ?? 'atb3'
    const { x, y } = pointIn(zone, next)
    const three = zone === 'c3l' || zone === 'c3r' || zone === 'atb3'
    return {
      x: Math.round(x),
      y: Math.round(y),
      made: next() < rate[zone],
      value: three ? 3 : 2,
      zone
    }
  })
  const zones = ZONES.map((zone) => {
    const of = shots.filter((s) => s.zone === zone)
    return {
      zone,
      fga: of.length,
      fgm: of.filter((s) => s.made).length,
      expected: Math.round(of.length * LEAGUE[zone] * 10) / 10
    }
  })
  return {
    shots,
    total: shots.length,
    made: shots.filter((s) => s.made).length,
    capped: false,
    zones,
    reason: null
  }
}

const CURRY = '201939'
const GILGEOUS_ALEXANDER = '1628983'
const THUNDER = '1610612760'
const LAST_FIVE = '1641705'
const BEFORE_THE_FILE = '893'

const ANSWERS: Record<string, unknown> = {
  // A shooter: most of it from above the break, and well over the league there.
  [CURRY]: chart(
    30,
    1352,
    { ra: 15, paint: 9, mid: 9, c3l: 4, c3r: 5, atb3: 58 },
    { ra: 0.68, paint: 0.47, mid: 0.45, c3l: 0.44, c3r: 0.47, atb3: 0.405 }
  ),
  // A scorer from the middle of the floor.
  [GILGEOUS_ALEXANDER]: chart(
    2,
    1610,
    { ra: 30, paint: 21, mid: 24, c3l: 2, c3r: 3, atb3: 20 },
    { ra: 0.7, paint: 0.52, mid: 0.5, c3l: 0.37, c3r: 0.4, atb3: 0.37 }
  ),
  // What a season's opponents shot against a good defense: under the league nearly everywhere.
  [`${THUNDER}:defense`]: chart(
    60,
    7218,
    { ra: 27, paint: 17, mid: 11, c3l: 5, c3r: 5, atb3: 35 },
    { ra: 0.612, paint: 0.405, mid: 0.4, c3l: 0.372, c3r: 0.405, atb3: 0.334 }
  ),
  [LAST_FIVE]: { shots: [], total: 12, made: 5, capped: false, zones: [], reason: null },
  [BEFORE_THE_FILE]: {
    shots: [],
    total: 0,
    made: 0,
    capped: false,
    zones: [],
    reason: 'Recorded from 1996-97.'
  }
}

const never = new Promise<never>(() => {})
const bridge = (window as any).api
bridge.stats.shots = (_league: string, request: { id: string; side?: string }) => {
  const answer =
    ANSWERS[request.side === 'defense' ? `${request.id}:defense` : request.id] ?? null
  return answer ? Promise.resolve(answer) : never
}

const regular = { gameTypes: ['regular'] }
const player = (id: string, scope: Record<string, unknown> = regular, seasons = [2026]) =>
  ({ entity: 'player', id, seasons, scope }) as never
const VERSION = '2026-06-18T09:12:44.000Z'

// The court and its table side by side need about 920 px, as a dashboard page gives them; the card
// needs a 1100 px viewport for it (see the learnings file).
const page = { width: 1000 } as const

// A player's Shooting tab: the zones shaded against the league, the figures beside the court.
export const ZonesAgainstTheLeague = () => (
  <div style={page}>
    <ShotChart request={player(CURRY)} version={VERSION} />
  </div>
)

// A team's Defense tab: the shots it faced, where under the league is the good side.
export const ShotsATeamFaced = () => (
  <div style={page}>
    <ShotChart
      request={
        { entity: 'team', id: THUNDER, seasons: [2026], scope: regular, side: 'defense' } as never
      }
      version={VERSION}
      title="Shot chart against"
      against
    />
  </div>
)

// The chart's other mode is its own state, so this story presses "Shots" once the chart is drawn.
function Marks(): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const timer = setInterval(() => {
      const shots = [...(box.current?.querySelectorAll('button') ?? [])].find(
        (b) => b.textContent === 'Shots'
      )
      if (!shots) return
      clearInterval(timer)
      shots.click()
    }, 20)
    return () => clearInterval(timer)
  }, [])
  return (
    <div style={page} ref={box}>
      <ShotChart request={player(GILGEOUS_ALEXANDER)} version={VERSION} />
    </div>
  )
}

// Every shot as a mark: makes filled, misses ringed.
export const MakesAndMisses = () => <Marks />

// A scope with too few attempts says so instead of shading zones.
export const TooFewShots = () => (
  <div style={page}>
    <ShotChart request={player(LAST_FIVE, { gameTypes: ['regular'], lastN: 1 })} version={VERSION} />
  </div>
)

// A season before the shot file starts: the reason, never an empty court.
export const BeforeTheShotFile = () => (
  <div style={page}>
    <ShotChart request={player(BEFORE_THE_FILE, regular, [1996])} version={VERSION} />
  </div>
)

// Until the read answers: the heading over the wait.
export const WaitingForShots = () => (
  <div style={page}>
    <ShotChart request={null} version={null} />
  </div>
)

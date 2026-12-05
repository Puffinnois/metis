import { createContext, createElement, useContext, useEffect, useId, useState } from 'react'

/**
 * Motion (D58, T1908): what moves, when, and only on the tokens of T1902 (`--motion-*` in main.css).
 *
 * - **The level** is the reader's choice in Settings (`data-motion` on <html>), and until they choose,
 *   the system's reduced-motion setting. CSS reads it through the tokens; what script decides (a
 *   claim, the hero's arrival, the carry) asks `motionLevel()`.
 * - **Nothing moves on a keyboard action** (D58's "Never"): J and K, the arrows, Enter on a row, a
 *   sort by keyboard, Space, Ctrl+Z, Back and Forward by key. The last input is noted before any
 *   handler sees it, so whatever a key sets going (a new page, a sort, a new scope) knows it was a key.
 * - **"Once" is per page opened** (the manager's ruling): a page opened by the pointer, or at launch,
 *   reveals its bars, chart and figures once; a page reached by a key, or returned to by Back or
 *   Forward, shows them at once. Within a page, a row drawn on a scroll, a sort, a filter or a new
 *   scope draws its bars at their width at once.
 */

export type MotionLevel = 'full' | 'reduced' | 'off'

/** The level drawn: the reader's choice, else the system's setting. */
export function motionLevel(root: HTMLElement = document.documentElement): MotionLevel {
  const chosen = root.dataset.motion
  if (chosen === 'full' || chosen === 'reduced' || chosen === 'off') return chosen
  const reduce =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return reduce ? 'reduced' : 'full'
}

export type Input = 'pointer' | 'key' | 'none'
let last: Input = 'none'

if (typeof window !== 'undefined') {
  // Captured before any handler, so a handler (or the render a key sets going) reads the input that
  // caused it. A modifier pressed alone is not an action.
  window.addEventListener('pointerdown', () => (last = 'pointer'), true)
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return
      last = 'key'
    },
    true
  )
}

/** The classes that run a motion once: what is drawn with one has been shown, whatever the level. */
export const ONCE = ['m-grow', 'm-reveal', 'm-roll', 'm-pop', 'm-rise', 'm-settle', 'm-arrive']

/**
 * Settles what is on screen: each element drawn with a motion is marked as shown, so choosing another
 * level in Settings (Off to Full), or the system's setting changing while none is chosen, does not
 * play the page under it again. A settled element keeps its mark until it goes: an element that moves
 * again is a new one (keyed by its visit), or has its class taken off and put back (`playOnce`).
 */
export function settleShown(root: ParentNode = document): void {
  for (const el of root.querySelectorAll(ONCE.map((c) => `.${c}`).join(',')))
    el.classList.add('m-settled')
}

if (typeof window !== 'undefined' && typeof MutationObserver !== 'undefined') {
  new MutationObserver(() => settleShown()).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-motion']
  })
  if (typeof window.matchMedia === 'function') {
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => {
      if (!document.documentElement.dataset.motion) settleShown()
    })
  }
}

/**
 * Plays a motion class on an element the page keeps (the hero's picture), taken off after `ms` by a
 * timer, not by `animationend`, which never comes where the level draws no animation. The time counts
 * from the first frame drawn with it, so a slow first frame does not cut it short; a class still on
 * from an earlier play is taken off first and put back a frame later, so it plays again. Returns its
 * cancel: the class off and its timers dropped.
 */
export function playOnce(el: HTMLElement, cls: string, ms: number): () => void {
  el.classList.remove('m-settled')
  let timer: ReturnType<typeof setTimeout> | undefined
  let frame = 0
  const start = (): void => {
    el.classList.add(cls)
    frame = requestAnimationFrame(() => {
      frame = 0
      timer = setTimeout(() => el.classList.remove(cls), ms)
    })
  }
  if (el.classList.contains(cls)) {
    el.classList.remove(cls)
    frame = requestAnimationFrame(start)
  } else start()
  return () => {
    if (frame) cancelAnimationFrame(frame)
    if (timer !== undefined) clearTimeout(timer)
    el.classList.remove(cls)
  }
}

// ---- The press ----

/** What takes the press (the sheet: a button, tab, chip, sort head or row). */
export const PRESSABLE =
  'button, [role="tab"], [role="button"], [role="menuitem"], [role="row"], a[href], [data-press]'

let pressed: Element | null = null
/** The control the pointer last pressed, kept after the release for a control acting on its click. */
let lastPressed: Element | null = null

/** The control the last pointer press landed on, while the last input is that press. */
export const lastPressedControl = (): Element | null => (last === 'pointer' ? lastPressed : null)

/** The control a pointer press lands on, or null (a disabled one takes none). */
export function pressTarget(target: EventTarget | null): Element | null {
  const el = target instanceof Element ? target.closest(PRESSABLE) : null
  if (!el) return null
  if ((el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true')
    return null
  return el
}

function release(): void {
  const was = pressed
  pressed = null
  if (!was) return
  was.removeAttribute('data-pressing')
  was.setAttribute('data-unpressing', '')
  // Off once its ease back is over (base, 160 ms); a new press of it ends it sooner.
  setTimeout(() => {
    if (pressed !== was) was.removeAttribute('data-unpressing')
  }, 200)
}

if (typeof window !== 'undefined') {
  // The pointer only: a key's click (Enter, Space) draws no press. Shown in the frame of the press,
  // before anything the press sets going.
  window.addEventListener(
    'pointerdown',
    (e) => {
      release()
      lastPressed = null
      if (e.button !== 0 || e.pointerType === 'touch') return
      const el = pressTarget(e.target)
      lastPressed = el
      if (!el) return
      pressed = el
      el.removeAttribute('data-unpressing')
      el.setAttribute('data-pressing', '')
    },
    true
  )
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', release, true)
  window.addEventListener('blur', release)
}

/** The last input: the pointer, a key, or none yet (the app's launch). */
export const lastInput = (): Input => last

/** For tests. */
export function setLastInput(input: Input): void {
  last = input
}

/** The star pops on a pointer press that adds a favourite; removing one, a key or undo only recolour it. */
export const starPops = (adding: boolean): boolean => adding && last === 'pointer'

let picks = 0
/** A pick made in the Compare tray's state (`useTray`): what may bring the tray in rising. */
export function notePick(): void {
  picks += 1
}
/** How many picks have been made: the tray compares it with the count it last saw. */
export const picksMade = (): number => picks

/**
 * Whether the Compare tray rises as it comes in: when a pointer pick brings it (from no picks to
 * some, `picked`: a pick was made since the tray last looked), and while it is still rising. A key's
 * pick, or an undo that brings the picks back (by the toast's button too), brings it at once. Its room
 * is taken at once either way: only its look moves.
 */
export function trayRises(was: number, now: number, rising: boolean, picked = true): boolean {
  if (was === 0 && now > 0) return picked && last === 'pointer'
  return rising && now > 0
}

/** Whether what happens now may move: not under Off, and not on a key. */
export const mayMove = (): boolean => motionLevel() !== 'off' && last !== 'key'

// ---- Page visits ----

/**
 * One opening of a page. `live`: its first reveal may move (opened by the pointer or at launch, not by
 * a key, not a return by Back or Forward).
 */
export interface Visit {
  id: number
  key: string
  live: boolean
  /** When it opened (`performance.now()`): a picture arriving within its opening may fade in. */
  at?: number
}

let visits = 0
let returning = false

/** A pointer press carrying its row's picture into the page it opens (lib/carry.ts). */
export interface Carried {
  kind: 'player' | 'team'
  /** The pressed picture's box in the window, or null where none was on screen. */
  from: { x: number; y: number; w: number; h: number } | null
  /** A copy of the pressed picture, which travels above the page (the page clips its own boxes). */
  ghost: HTMLElement | null
  at: number
}
let carried: Carried | null = null

export function setCarried(c: Carried | null): void {
  carried = c
}

/** The carry for the page drawn now, taken once: the hero that is there when its page first draws. */
export function takeCarried(now = performance.now()): Carried | null {
  const c = carried
  carried = null
  // A press whose page took long to arrive is not this page's (it would be drawn at once anyway).
  return c && now - c.at < CARRY_FRESH_MS ? c : null
}
const CARRY_FRESH_MS = 1500

/** Back, Forward or a page from Back's list: the page shown next is a return, which reveals nothing. */
export function noteReturn(): void {
  returning = true
}

function nextVisit(key: string): Visit {
  return { id: ++visits, key, live: !returning && last !== 'key', at: performance.now() }
}

/** A page key's subject not chosen yet (the leader shown by default arrives once read). */
export const PENDING = '?'

/**
 * Whether `next` is the same opening as `was`: the same page, with a subject that was pending now
 * known (Players opened with no player chosen, then its default arriving). One opening, one visit.
 */
export function sameOpening(was: string, next: string): boolean {
  const a = was.split('|')
  const b = next.split('|')
  return a.length === b.length && a.every((p, i) => p === b[i] || p === PENDING)
}

const VisitContext = createContext<Visit>({ id: 0, key: '', live: true })
/** A visit given directly: for a part drawn outside `MotionVisits`, and for tests. */
export const VisitProvider = VisitContext.Provider

/**
 * Around a screen's pages: a new visit each time `page` changes (the same key as the peek's: league,
 * screen and subject). A screen with no provider counts as one visit, live.
 */
export function MotionVisits({
  page,
  children
}: {
  page: string
  children: React.ReactNode
}): React.JSX.Element {
  const [visit, setVisit] = useState(() => nextVisit(page))
  if (visit.key !== page)
    setVisit(sameOpening(visit.key, page) ? { ...visit, key: page } : nextVisit(page))
  // The return is spent once the page it named is shown, and so is a carry: a hero not drawn with its
  // page's first draw (a page still loading) settles in place instead (`heroArrival`).
  useEffect(() => {
    returning = false
    carried = null
  }, [visit.id])
  return createElement(VisitContext.Provider, { value: visit }, children)
}

export const useVisit = (): Visit => useContext(VisitContext)

/**
 * The first reveal of a surface (a page's bars, its chart, its hero, its headline figures) in a visit.
 * Each surface is decided once, at its first claim in the visit, and the answer is final for the
 * visit (the manager's ruling of 2026-12-05): it moves only if the visit is live, the level is not
 * Off and the last input was not a key (the pointer, or none yet at launch). A refusal is final too:
 * no later pointer press, change of level or data arriving re-opens it. A surface first claimed later
 * in the visit (a tab first opened by a pointer press) is decided then, by the same test.
 *
 * Elements drawn while a moving reveal is under way take part: each gets its place (for a stagger)
 * and how long the reveal has been running, so one drawn late (a part of the page re-mounted as its
 * last reads arrive) joins it where it has got to. Once it is over (`REVEAL_OPEN_MS`: the slowest
 * token and the stagger of ten), what is drawn on the surface (a row drawn on a scroll, a section read
 * later, a sort, a filter, a new scope) is drawn at once: null.
 */
export const REVEAL_OPEN_MS = 800

interface Surface {
  moves: boolean
  at: number
  n: number
  /** Each element's claim while the window is open (none kept once it has closed, nor for a refusal). */
  by: Map<string, Claim> | null
}

/** The current visit's decisions; the next visit drops them, and nothing else does. */
let decided: { visit: number; surfaces: Map<string, Surface> } = { visit: 0, surfaces: new Map() }

export interface Claim {
  place: number
  /** Milliseconds since the surface's reveal began. */
  since: number
}

/** The current visit's decisions, started afresh for a newer visit. Null for an older one. */
function decisionsOf(visit: Visit): Map<string, Surface> | null {
  if (visit.id > decided.visit) decided = { visit: visit.id, surfaces: new Map() }
  return visit.id === decided.visit ? decided.surfaces : null
}

/**
 * An element's claim on its surface's reveal (`by`: the element's own id, so a render done twice,
 * under StrictMode or redone after an interruption, gets the same claim). Null where the surface does
 * not move, or its window has closed.
 */
export function claimReveal(
  visit: Visit,
  surface: string,
  now = performance.now(),
  by: string | null = null
): Claim | null {
  const surfaces = decisionsOf(visit)
  if (!surfaces) return null
  let s = surfaces.get(surface)
  if (!s) {
    const moves = visit.live && last !== 'key' && motionLevel() !== 'off'
    s = { moves, at: now, n: 0, by: moves ? new Map() : null }
    surfaces.set(surface, s)
  }
  if (!s.moves) return null
  const kept = by !== null ? s.by?.get(by) : undefined
  if (kept) return kept
  const since = now - s.at
  if (since > REVEAL_OPEN_MS) {
    s.by = null
    return null
  }
  const claim = { place: s.n++, since: Math.round(since) }
  if (by !== null) s.by?.set(by, claim)
  return claim
}

/** How long a page with nothing decided yet (still loading) lets a picture arriving fade in. */
const LOADING_FADE_MS = 4000

/**
 * Whether a picture arriving now may fade in: from the visit's start until the page's first reveal
 * window has closed (the first surface decided in the visit, and only if it moves), then at once. A
 * page with no surface decided yet (its reads not in) lets one fade for `LOADING_FADE_MS`. Never on a
 * page reached by a key, after a key, or at Off.
 */
export function arrivingFades(visit: Visit, now = performance.now()): boolean {
  if (!visit.live || last === 'key' || motionLevel() === 'off') return false
  const surfaces = decisionsOf(visit)
  if (!surfaces) return false
  const first = surfaces.values().next().value as Surface | undefined
  if (first) return first.moves && now - first.at <= REVEAL_OPEN_MS
  return visit.at === undefined || now - visit.at <= LOADING_FADE_MS
}

/** For tests. */
export function forgetMotion(): void {
  decided = { visit: 0, surfaces: new Map() }
  picks = 0
  visits = 0
  returning = false
  carried = null
  last = 'none'
}

type Box = { x: number; y: number; w: number; h: number }

/**
 * Where the pressed picture's copy ends its travel: the transform that lays a box `from` over the
 * hero's picture `to`, scaled about its top left to fit inside it and centred there (the two boxes'
 * shapes differ). Null where the boxes cannot be compared (nothing drawn).
 */
export function travelTo(from: Box, to: Box): string | null {
  if (to.w <= 0 || to.h <= 0 || from.w <= 0 || from.h <= 0) return null
  const s = Math.min(to.w / from.w, to.h / from.h)
  const dx = to.x + (to.w - from.w * s) / 2 - from.x
  const dy = to.y + (to.h - from.h * s) / 2 - from.y
  return `translate(${Math.round(dx)}px, ${Math.round(dy)}px) scale(${s.toFixed(3)})`
}

/** Runs `done` once an element's own animation ends (not a child's): for the travelling copy, at Full. */
function whenDone(el: HTMLElement, done: () => void): void {
  const end = (e: AnimationEvent): void => {
    if (e.target !== el) return
    el.removeEventListener('animationend', end)
    done()
  }
  el.addEventListener('animationend', end)
}

/**
 * The hero's arrival on a page opened by the pointer (D58, T1908), run once its band is laid out.
 * Where a carry is waiting for this page with the pressed picture on screen, a copy of that picture
 * travels, above the page, from where it was pressed to the hero picture's place (one read of that
 * box, in the frame before the page's first paint: the only layout read) and gives way there to the hero's own picture; otherwise the picture
 * settles in place with the name. `live` is the hero's first reveal in its visit
 * (`useReveal('hero')`); the name's settle is drawn by the hero itself. Reduced makes the settle a
 * crossfade and Off nothing (main.css); neither carries.
 */
export function heroArrival(band: HTMLElement, live: boolean, c: Carried | null): () => void {
  const none = (): void => {}
  if (!live || motionLevel() === 'off') return none
  const sel =
    c?.kind === 'team'
      ? '[data-picture="team"]'
      : '[data-picture="portrait"], [data-picture="team"]'
  const picture = band.querySelector<HTMLElement>(sel)
  if (!picture) return none
  const from = c?.from
  const ghost = c?.ghost
  // The settle's longest (moderate, 240 ms) and a frame's margin.
  if (!from || !ghost) return playOnce(picture, 'm-settle', 300)
  // Hidden from the page's first paint; its box is read in the frame before that paint, once every
  // effect has run (the page's scroll back to its top among them), and the copy laid on.
  picture.classList.add('m-under')
  let stop = (): void => picture.classList.remove('m-under')
  const frame = requestAnimationFrame(() => {
    const r = picture.getBoundingClientRect()
    const to = travelTo(from, { x: r.left, y: r.top, w: r.width, h: r.height })
    if (!to || !picture.isConnected) {
      picture.classList.remove('m-under')
      return
    }
    stop = travel(picture, ghost, from, to)
  })
  // Ends it wherever it has got to: the frame dropped, the copy gone, the picture shown.
  return () => {
    cancelAnimationFrame(frame)
    stop()
  }
}

/**
 * The copy's travel to the hero's picture, and its hand-over there. Returns its cancel, which ends
 * the travel completely: the copy removed, the picture shown with no class on, the listeners and the
 * timer dropped.
 */
function travel(picture: HTMLElement, ghost: HTMLElement, from: Box, to: string): () => void {
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${from.x}px`,
    top: `${from.y}px`,
    width: `${from.w}px`,
    height: `${from.h}px`,
    margin: '0'
  })
  ghost.style.setProperty('--m-to', to)
  ghost.setAttribute('aria-hidden', 'true')
  ghost.setAttribute('data-carry-ghost', '')
  ghost.classList.add('m-ghost')
  document.body.appendChild(ghost)
  // The hand-over, once the copy has landed and the hero's own picture is drawn (its image loaded, or
  // its fallback, which is there at once), and at the latest `HANDOVER_MS` after the landing: the copy
  // fades out as the picture fades in, fast. Nothing waits on it; only the picture's look does.
  let landed = false
  let loaded = imageReady(picture)
  let given = false
  let late: ReturnType<typeof setTimeout> | undefined
  let arrive = (): void => {}
  const unlisten = (): void => {
    picture.removeEventListener('load', onLoad, true)
    picture.removeEventListener('error', onLoad, true)
    if (late !== undefined) clearTimeout(late)
  }
  const give = (): void => {
    if (given) return
    given = true
    unlisten()
    picture.classList.remove('m-under')
    arrive = playOnce(picture, 'm-arrive', 200)
    ghost.classList.add('m-ghost-out')
    whenDone(ghost, () => ghost.remove())
  }
  const onLoad = (): void => {
    loaded = true
    if (landed) give()
  }
  picture.addEventListener('load', onLoad, true)
  picture.addEventListener('error', onLoad, true)
  whenDone(ghost, () => {
    if (given) return
    landed = true
    if (loaded) give()
    else late = setTimeout(give, HANDOVER_MS)
  })
  return () => {
    given = true
    unlisten()
    arrive()
    picture.classList.remove('m-under')
    ghost.remove()
  }
}

const HANDOVER_MS = 600

/** Whether a picture shows its image: none asked for, or the one asked for has loaded or failed. */
function imageReady(picture: HTMLElement): boolean {
  const img = picture.querySelector('img')
  return !img || img.complete
}

/**
 * This element's part in its surface's first reveal in the visit: its place (0, 1, 2 …) and how long
 * the reveal has run, or a null place. It is decided the first time the element is `ready` (its data
 * in) in each visit and kept, so a re-render never starts it again. `key` changes with the visit: put
 * it on the moving element, so an element kept from one page to the next (the same row on another
 * player's page) moves again.
 */
export function useReveal(
  surface: string | null,
  ready = true
): { place: number | null; since: number; key: number } {
  const visit = useVisit()
  const id = useId()
  const [decided, setDecided] = useState<{ visit: number; claim: Claim | null } | null>(null)
  let claim: Claim | null = null
  if (surface !== null && ready && decided?.visit !== visit.id) {
    // Decided in render, once per visit (React draws again at once with it kept); the element's id
    // makes a render done twice the same claim.
    claim = claimReveal(visit, surface, undefined, id)
    setDecided({ visit: visit.id, claim })
  } else if (surface !== null && decided?.visit === visit.id) {
    claim = decided.claim
  }
  return { place: claim?.place ?? null, since: claim?.since ?? 0, key: visit.id }
}

/**
 * A bar's delay: 40 ms apart, the first ten (the sheet's figure; past ten they start together), less
 * the time the reveal has already run (a negative delay starts it part-way).
 */
export const growDelay = (place: number, since = 0): string =>
  `${Math.min(place, 10) * 40 - since}ms`

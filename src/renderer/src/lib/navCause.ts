/*
 * Why the page changed, in the console, in dev mode only. A page opened from the jump box was once
 * seen to give way to the home a moment later, in the page's season, and no run with timing changed
 * by a recorder showed it again; so every change of screen says who asked for it, with the stack of
 * the call, and every page pushed on the history says the cause it came from. A push of the home
 * carries the stack of the call that asked for it. Warnings, because the drives keep those.
 */

let on = false
let asked: { cause: string; to: string; stack: string; at: number } | null = null
let label: { cause: string; at: number } | null = null
// The screen of the page last on the history: where a screen asked for comes from.
let current = ''

/** A label is the cause of a change asked for within this long; after, the change is unlabelled. */
const LABEL_MS = 1000

export function setNavLog(next: boolean): void {
  on = next
}

/** The action about to ask for a page: "nav players", "box player \"Sheryl Swoopes\"", "door L pts". */
export function noteNav(cause: string): void {
  if (on) label = { cause, at: performance.now() }
}

/** The call's stack, its frames as names, without this module's own and React's. */
function frames(): string {
  const lines = (new Error().stack ?? '').split('\n').slice(1)
  return lines
    .map((l) => l.trim().replace(/^at /, ''))
    .map((l) => l.replace(/\s*\(?[a-z]+:\/\/.*$/i, '').trim())
    .filter((l) => l && !/^(screenAsked|frames|Object\.|dispatch|runWithFiber|batched)/.test(l))
    .slice(0, 8)
    .join(' < ')
}

/** A screen is asked for: from the screen's own setter, so no caller is missed. */
export function screenAsked(to: string): void {
  const from = current
  if (!on || to === from) return
  const cause = label && performance.now() - label.at < LABEL_MS ? label.cause : 'unlabelled'
  asked = { cause, to, stack: frames(), at: performance.now() }
  console.warn(`[nav] asked ${from} → ${to} (${cause}) | ${asked.stack}`)
}

/**
 * What a shell reports to the history, with what decides a replace: the shell's own id (a new one is
 * a remount), whether a fallback made it a replace, and whether the league's restore was pending.
 */
export function navReport(
  instance: string,
  screen: string,
  replace: boolean,
  fellBack: number,
  restoring: boolean,
  chosen: number | null
): void {
  if (on)
    console.warn(
      `[nav] report ${instance} ${screen} replace=${replace} fellBack=${fellBack} restoring=${restoring} chosen=${chosen ?? '-'}`
    )
}

/** A page went on the history: a new one after the one on screen, or one put in its place. */
export function navPushed(screen: string, words: string, replace: boolean): void {
  current = screen
  if (!on) return
  const recent = asked && performance.now() - asked.at < LABEL_MS ? asked : null
  // A label is only the cause of what follows it closely: an older one would put the last box or
  // door on a push that came from elsewhere, the very push this log is for.
  const fresh = label && performance.now() - label.at < LABEL_MS ? label : null
  const cause = recent?.to === screen ? recent.cause : fresh ? fresh.cause : 'unlabelled'
  const how = replace ? 'replaced by' : 'push'
  if (screen === 'home' && !replace) {
    console.warn(`[nav] HOME PUSHED ${words} (${cause}) | asked at ${recent?.stack ?? 'none'}`)
    console.trace('[nav] home pushed')
  } else console.warn(`[nav] ${how} ${screen} ${words} (${cause})`)
}

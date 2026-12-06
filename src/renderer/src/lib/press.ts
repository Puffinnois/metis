import { startTransition } from 'react'

/**
 * Acting on the press (D58, T1909): a tab, a sort head or a row answers when the mouse button goes
 * down, not when it comes up, so its state is drawn in the frame of the press and the read follows.
 * A hand's click holds the button down for 60 to 120 ms; that much is gained on every one.
 *
 * - The mouse and the pen act on the press of the main button, with no modifier key held: a press
 *   with one (Ctrl on a Mac opens the context menu, Shift extends a selection) is left to the click,
 *   as before.
 * - The keyboard (Enter and Space make a click with no pointer), touch (a finger put down may be the
 *   start of a scroll) and a click with no press before it (assistive technology, the platform, a
 *   script) act on the click.
 * - A press that acted is not acted on again by the click that ends it, on this control or any other:
 *   the screen may have changed under the pointer between the two, and the click then lands on
 *   whatever is there now. That click is swallowed before it reaches any handler.
 * - A disabled control (`disabled` or `aria-disabled`) does nothing: Chromium sends it the press.
 * - What a press does runs as a transition: the press's own frame is painted first (the hover and
 *   pressed states), and the screen it changes follows in the next frames rather than holding it.
 */

let lastPointer = 'mouse'
/** The element whose press acted, until the gesture ends (its click, or the next press or key). */
let acted: Element | null = null

if (typeof window !== 'undefined') {
  // Captured before any handler: the click that follows a touch knows it was one, and a new gesture
  // forgets the last one's press.
  window.addEventListener(
    'pointerdown',
    (e) => {
      lastPointer = e.pointerType
      acted = null
    },
    true
  )
  window.addEventListener('keydown', () => (acted = null), true)
  window.addEventListener(
    'click',
    (e) => {
      // The click that ends a press which acted, landed outside the element pressed (it was
      // re-drawn or replaced): the press has done what it does.
      if (!acted) return
      if (e.detail > 0 && !(e.target instanceof Node && acted.contains(e.target))) {
        e.stopPropagation()
        e.preventDefault()
        acted = null
        return
      }
      // The gesture is over once this click has been handled. Cleared after the dispatch rather than
      // by a listener after the handlers, which a handler stopping the click (a name's `stop`) would
      // skip; and only if no new press has come since.
      const was = acted
      setTimeout(() => {
        if (acted === was) acted = null
      })
    },
    true
  )
}

/**
 * Presses a control inside another has acted on: the outer one leaves them alone. Marked on the event
 * rather than stopped, so the press still reaches the document, where an open popover or hover card
 * hears it as a press outside and closes (Radix's outside-press).
 */
const handled = new WeakSet<Event>()

const INNER = 'button, a, input, select, textarea, [role=button], [role=menuitem], [role=checkbox]'

const disabled = (el: Element): boolean =>
  (el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true'

/**
 * Whether the event is not `el`'s own press: it started on a control inside (a row's star or its
 * name), or on something portalled out of it (a head's doorway card), whose events React still
 * bubbles up the components though the card is elsewhere on the page.
 */
const onInner = (e: { target: EventTarget; currentTarget: Element }): boolean => {
  if (!e.currentTarget.contains(e.target as Node)) return true
  const inner = (e.target as Element).closest?.(INNER)
  return !!inner && inner !== e.currentTarget && e.currentTarget.contains(inner)
}

export interface PressProps<E extends HTMLElement> {
  onPointerDown: (e: React.PointerEvent<E>) => void
  onClick: (e: React.MouseEvent<E>) => void
}

/**
 * The handlers to spread on a control that acts on the press. `stop` keeps a parent that acts too (a
 * name's link inside a row that selects) from acting on the same press or click.
 */
export function onPress<E extends HTMLElement>(
  act: () => void,
  { stop = false }: { stop?: boolean } = {}
): PressProps<E> {
  return {
    onPointerDown: (e) => {
      if (handled.has(e.nativeEvent)) return
      if (stop) handled.add(e.nativeEvent)
      if (e.button !== 0 || e.pointerType === 'touch') return
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
      if (disabled(e.currentTarget) || onInner(e)) return
      acted = e.currentTarget
      startTransition(act)
    },
    onClick: (e) => {
      if (stop) e.stopPropagation()
      if (disabled(e.currentTarget) || onInner(e)) return
      // The click that ends a press which acted here.
      if (acted && e.detail > 0 && lastPointer !== 'touch') return
      startTransition(act)
    }
  }
}

/**
 * The control whose pointer press is acting now (a row, a name), or null: what a press sets going (a
 * page opened, T1908's carry) knows the pointer did it, and from where.
 */
export const pressedControl = (): Element | null => acted

/** Forgets the gesture under way: for tests. */
export function forgetPress(): void {
  lastPointer = 'mouse'
  acted = null
}

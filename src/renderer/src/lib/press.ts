/**
 * Acting on the press (D58, T1909): a tab, a sort head or a row answers when the mouse button goes
 * down, not when it comes up, so its state is drawn in the frame of the press and the read follows.
 * A hand's click holds the button down for 60 to 120 ms; that much is gained on every one.
 *
 * - The mouse and the pen act on the press of the main button.
 * - The keyboard (Enter and Space make a click with no pointer: `detail` 0) and a script's click act
 *   on the click, as before.
 * - Touch acts on the click: a finger put down may be the start of a scroll.
 * - A press that acted is not acted on again by the click that follows it.
 */

let lastPointer = 'mouse'
if (typeof window !== 'undefined') {
  // Captured before any handler: the click that follows a touch knows it was one.
  window.addEventListener('pointerdown', (e) => (lastPointer = e.pointerType), true)
}

const INNER = 'button, a, input, select, textarea, [role=button], [role=menuitem], [role=checkbox]'

export interface PressProps<E extends HTMLElement> {
  onPointerDown: (e: React.PointerEvent<E>) => void
  onClick: (e: React.MouseEvent<E>) => void
}

/**
 * The handlers to spread on a control that acts on the press. `stop` keeps the press and the click
 * from reaching a parent that acts too: a name's link inside a row that selects.
 */
export function onPress<E extends HTMLElement>(
  act: () => void,
  { stop = false }: { stop?: boolean } = {}
): PressProps<E> {
  return {
    onPointerDown: (e) => {
      if (stop) e.stopPropagation()
      if (e.button !== 0 || e.pointerType === 'touch') return
      // A press on a control inside this one (a row's star or its name) is that control's.
      const inner = (e.target as Element).closest(INNER)
      if (inner && inner !== e.currentTarget && e.currentTarget.contains(inner)) return
      act()
    },
    onClick: (e) => {
      if (stop) e.stopPropagation()
      if (e.detail === 0 || lastPointer === 'touch') act()
    }
  }
}

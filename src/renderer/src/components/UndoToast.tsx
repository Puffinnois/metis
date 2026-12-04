import { useEffect, useState } from 'react'
import {
  dismissToast,
  hasOwnUndo,
  TOAST_MS,
  undoLast,
  undoStep,
  useUndoToast,
  type UndoToast as Toast
} from '@/lib/undo'

/**
 * The undo toast and Ctrl+Z (D59): the key takes back the latest change of the page on show, `place`,
 * and the toast names what was undone; after a change that loses something (a view deleted, a filter
 * removed) it offers Undo first. Mounted once by the shell.
 */
export function UndoToast({ place }: { place: string }): React.JSX.Element | null {
  const toast = useUndoToast()

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const z = e.key === 'z' || e.key === 'Z'
      if (!z || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.defaultPrevented) return
      if (hasOwnUndo(e.target)) return
      // A panel, menu or dialog open over the board: the key is not for the board underneath.
      if (document.querySelector(OVER_THE_PAGE)) return
      e.preventDefault()
      void undoLast(place)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [place])

  // The live region stays mounted, so a screen reader hears each toast as it is put in it.
  return (
    <div role="status" aria-live="polite" aria-atomic="true" data-undo-live="">
      {toast && <ToastBox key={toast.id} toast={toast} />}
    </div>
  )
}

/** What is open over the page while it shows: a part's panel, a menu, a dialog, a list. */
const OVER_THE_PAGE = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'

/** Shown for TOAST_MS, held while the pointer or focus is on it so Undo can be reached. */
function ToastBox({ toast }: { toast: Toast }): React.JSX.Element {
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held) return
    const timer = setTimeout(() => dismissToast(toast.id), TOAST_MS)
    return () => clearTimeout(timer)
  }, [toast.id, held])
  return (
    <div
      data-undo-toast=""
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="fixed bottom-5 left-1/2 z-50 flex h-9 max-w-[min(560px,calc(100vw-48px))] -translate-x-1/2 items-center gap-3 rounded-[9px] bg-[var(--ink)] pr-1.5 pl-3.5 text-[12.5px] text-[var(--paper)] shadow-[0_10px_28px_var(--shadow-c)]"
    >
      <span className="min-w-0 truncate">{toast.text}</span>
      {toast.step !== undefined && (
        <button
          type="button"
          onClick={() => void undoStep(toast.step!)}
          className="h-[26px] shrink-0 cursor-pointer rounded-[6px] bg-[color-mix(in_oklab,var(--paper)_18%,var(--ink))] px-2.5 font-semibold text-[var(--paper)] focus-visible:outline-2 focus-visible:outline-[var(--paper)]"
        >
          Undo · Ctrl Z
        </button>
      )}
      {toast.step === undefined && <span className="w-1.5" />}
    </div>
  )
}

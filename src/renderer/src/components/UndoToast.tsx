import { useEffect } from 'react'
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
      e.preventDefault()
      void undoLast(place)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [place])

  if (!toast) return null
  return <ToastBox key={toast.id} toast={toast} />
}

function ToastBox({ toast }: { toast: Toast }): React.JSX.Element {
  useEffect(() => {
    const timer = setTimeout(() => dismissToast(toast.id), TOAST_MS)
    return () => clearTimeout(timer)
  }, [toast.id])
  return (
    <div
      role="status"
      data-undo-toast=""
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

import { createContext, useContext } from 'react'
import type { PeekTarget } from './peek'

/**
 * The peek's one entry point (T1913): a screen's name asks for its card through `usePeek().show`.
 * T1909's rest on a link calls the same. Null outside a stats screen's `PeekProvider`.
 */
export interface PeekApi {
  /** Opens the card on a name: the entry point every screen uses. */
  show: (target: PeekTarget, anchor: HTMLElement, via?: 'pointer' | 'key') => void
  /** The pointer rests on a name: open after `REST_MS` unless it moves off or a key moves first. */
  arm: (target: PeekTarget, anchor: HTMLElement) => void
  /** The pointer left a name or the card: close after `LEAVE_MS` unless it comes back. */
  leave: () => void
  /** Space on a focused row: the card for the name inside it, or shut. */
  toggle: (target: PeekTarget, anchor: HTMLElement) => void
  close: () => void
  /** Whether this pointer event moved the pointer: a list scrolled under a still pointer did not. */
  moved: () => boolean
  isOpenFor: (target: PeekTarget) => boolean
}

export const PeekContext = createContext<PeekApi | null>(null)

export const usePeek = (): PeekApi | null => useContext(PeekContext)

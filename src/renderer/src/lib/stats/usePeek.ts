import { createContext, useContext } from 'react'
// Step 2 of T1913: T1909's `@/lib/linkRest`.
import type { LinkTarget } from './linkRestStandIn'

/**
 * The peek's entry point (T1913), for what is not a rest on a link: Space on a focused row
 * (`toggle`), or a screen that opens a card itself (`show`). Both take the link's target and its
 * element, which the card is placed against. Null outside a stats screen's `PeekProvider`.
 */
export interface PeekApi {
  show: (target: LinkTarget, element: HTMLElement, via?: 'pointer' | 'key') => void
  /** Space on a focused row: the card for its link, or shut when it is already open. */
  toggle: (target: LinkTarget, element: HTMLElement) => void
  close: () => void
}

export const PeekContext = createContext<PeekApi | null>(null)

export const usePeek = (): PeekApi | null => useContext(PeekContext)

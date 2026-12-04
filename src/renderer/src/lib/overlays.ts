/**
 * What sits over the page, for the app's global keys. The peek card (T1913) is a dialog to a screen
 * reader but never modal: a card under the pointer, or one Tabbed into, blocks no key and no mouse
 * button, so both lists pass over it.
 */

/** Ctrl+Z is not the board's while one of these is open (UndoToast). */
export const OVER_THE_PAGE =
  '[role="dialog"]:not([data-peek-card]), [role="alertdialog"], [role="menu"], [role="listbox"]'

/**
 * Back and Forward leave these alone (App). Only one that is open counts: the dev notes panel stays a
 * dialog while collapsed, and is not one.
 */
export const OVERLAYS =
  '[role="dialog"][data-state="open"]:not([data-peek-card]), [role="alertdialog"][data-state="open"], [role="menu"], [role="listbox"]'

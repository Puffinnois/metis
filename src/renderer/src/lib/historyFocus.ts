/**
 * Puts the keyboard back on ← (or → where ← is greyed out) once the page chosen is open. A page of
 * the other league builds the nav again, so the button that had the focus is gone: the nav's own is
 * looked up a couple of frames later, when the new one is there. Left alone if the focus went
 * somewhere else meanwhile.
 */
export function focusHistoryButton(): void {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const active = document.activeElement
      if (active instanceof HTMLElement && active !== document.body && active.isConnected) {
        const ours = ['Back', 'Forward'].includes(active.getAttribute('aria-label') ?? '')
        // Somewhere else on purpose, or still on a live arrow: nothing to do.
        if (!ours || !(active as HTMLButtonElement).disabled) return
      }
      const button = (label: string): HTMLButtonElement | null =>
        document.querySelector<HTMLButtonElement>(`nav button[aria-label="${label}"]`)
      const back = button('Back')
      ;(back && !back.disabled ? back : button('Forward'))?.focus()
    })
  )
}

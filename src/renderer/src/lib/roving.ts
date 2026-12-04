/**
 * Arrow keys inside a group of tabs or radios, as their roles promise (WAI-ARIA): the group is one Tab
 * stop, on the chosen item, and the arrows, Home and End move within it. A radio is chosen as focus
 * moves onto it; a tab only takes focus, and Enter or Space opens it, so passing over a category does
 * not run a query for each.
 */
export function moveByArrows(e: React.KeyboardEvent<HTMLElement>): void {
  const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']
  if (!keys.includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return
  const items = [
    ...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"], [role="radio"]')
  ].filter((b) => !b.disabled)
  const at = items.indexOf(document.activeElement as HTMLButtonElement)
  if (at < 0 || items.length < 2) return
  e.preventDefault()
  const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp'
  const next =
    e.key === 'Home'
      ? 0
      : e.key === 'End'
        ? items.length - 1
        : (at + (back ? -1 : 1) + items.length) % items.length
  const target = items[next]
  target.focus()
  if (target.getAttribute('role') === 'radio') target.click()
}

/** The one Tab stop of a roving group: the chosen item, or the first when none is. */
export function rovingIndex(chosen: boolean, first: boolean, anyChosen: boolean): 0 | -1 {
  return chosen || (!anyChosen && first) ? 0 : -1
}

/**
 * The Tab stops of a group whose items may be disabled: the chosen item if it can take focus, else the
 * first that can, so the group never loses its stop (the date range chosen while no season is).
 */
export function rovingStops(items: readonly { chosen: boolean; disabled?: boolean }[]): (0 | -1)[] {
  const can = (i: number): boolean => !items[i].disabled
  const chosen = items.findIndex((x, i) => x.chosen && can(i))
  const stop = chosen >= 0 ? chosen : items.findIndex((_, i) => can(i))
  return items.map((_, i) => (i === stop ? 0 : -1))
}

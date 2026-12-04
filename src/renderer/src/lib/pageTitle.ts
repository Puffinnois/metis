import { createContext, useContext, useEffect } from 'react'

/**
 * What a page shows, in words, as the page itself knows it (a player's name, a game's teams), for the
 * history's trail and list (D59, T1914). The shell provides it; a screen rendered alone has none.
 * `subject` names the page the title belongs to (`player:<id>`), so a title still arriving from the
 * page before is never put on the next.
 */
export const PageTitleContext = createContext<
  ((subject: string, title: string | null) => void) | null
>(null)

export function usePageTitle(subject: string | null, title: string | null): void {
  const set = useContext(PageTitleContext)
  useEffect(() => {
    if (set && subject !== null) set(subject, title)
  }, [set, subject, title])
}

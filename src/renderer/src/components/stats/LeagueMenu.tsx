import { useEffect, useRef } from 'react'
import { DropdownMenu } from 'radix-ui'
import { Check, ChevronDown } from 'lucide-react'
import { LeagueMark } from '@/components/pictures/LeagueMark'
import { downloadOf, leagueHolds, menuNote, useLeagueDownloads } from '@/lib/stats/downloads'
import type { NavLocation } from '@/lib/navHistory'
import { setLeague, useLeague } from '@/lib/stats/league'
import { switchLine, switchTarget, useOfferedSwitch } from '@/lib/stats/leagueSwitch'
import { cn } from '@/lib/utils'
import { LEAGUE_COLOURS, LEAGUE_IDS, LEAGUES, type LeagueId } from '@shared/leagues'

/**
 * A league's mark: the picture where ESPN has one, and for the colleges, which have none, the
 * letters NCAA on a chip of the league's colour framed in court blue, as the design draws them (D58).
 */
function Mark({
  id,
  size,
  monogram = false
}: {
  id: LeagueId
  size: number
  /** In the menu's tile, a small monogram stands in for a missing picture; in the button, nothing. */
  monogram?: boolean
}): React.JSX.Element {
  const l = LEAGUES[id]
  // The name is written beside the mark, so a mark with no picture never repeats it.
  if (!id.startsWith('ncaa'))
    return (
      <LeagueMark
        league={id}
        name={l.name}
        size={size}
        fallback={
          monogram ? (
            <span
              data-picture-fallback="monogram"
              className="font-cond text-[13px] font-bold text-fg-3"
            >
              {l.name.slice(0, 1)}
            </span>
          ) : null
        }
      />
    )
  return (
    <span
      role="img"
      aria-label={l.name}
      title={l.name}
      className="inline-flex flex-none items-center justify-center"
      style={{
        width: Math.round(size * 1.15),
        height: Math.round(size * 0.77),
        // Court blue frames both; the women's orange takes near-black letters (white is 3.1:1 on it).
        background: `#${LEAGUE_COLOURS[id].primary}`,
        color: id === 'ncaaw' ? '#1b1b1b' : '#ffffff',
        boxShadow: `inset 0 0 0 1.5px #${LEAGUE_COLOURS.ncaam.primary}`,
        fontFamily: "'Graduate', serif",
        fontSize: Math.max(7, Math.round(size * 0.35))
      }}
    >
      NCAA
    </span>
  )
}

// The shell is built again for the league picked, so the menu's button is a new one: it takes the
// focus back, and a keyboard user stays where they were.
let refocus = false

/**
 * The league menu beside the mark (D35): the league on screen by its mark and name (D58), and
 * every league in the registry, with a note on one that is off or has no tables built yet: its real
 * state, from the download setting. Picking one switches every screen to it. On a linked player's
 * page, the paired league opens that player's page there instead, and its item says so (T1304.4).
 */
export function LeagueMenu({
  onOpenPage
}: {
  /** Opens a page of any league, switching to it first (`openPage` in `App.tsx`). */
  onOpenPage?: (location: NavLocation) => void
}): React.JSX.Element {
  const league = useLeague()
  const downloads = useLeagueDownloads()
  const offered = useOfferedSwitch()
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!refocus) return
    refocus = false
    button.current?.focus()
  }, [])

  const pick = (id: string): void => {
    if (id === league.id) return
    refocus = true
    // One move either way, so Back has one page to return to: the player's page in the paired
    // league, or the league as before.
    const to = onOpenPage ? switchTarget(offered, league.id, id as LeagueId) : null
    if (to && onOpenPage) onOpenPage(to)
    else setLeague(id as LeagueId)
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          ref={button}
          type="button"
          title="Switch league"
          aria-label={`League: ${league.name}`}
          className="flex h-8 cursor-pointer items-center gap-2 rounded-[var(--lg-pill)] border border-line bg-panel-2 pr-2 pl-1.5 text-[12.5px] leading-none font-semibold text-fg hover:bg-hover data-[state=open]:bg-hover"
        >
          <Mark id={league.id} size={20} />
          {/* The narrowest windows show the mark alone; the button's label still names the league. */}
          <span className="lg-display text-[13px] whitespace-nowrap max-[1099px]:sr-only">
            {league.name}
          </span>
          <ChevronDown className="size-3.5 text-fg-3" aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 flex min-w-[300px] flex-col rounded-[var(--lg-radius)] bg-panel py-1 text-[12.5px] shadow-[0_0_0_1px_var(--line),0_10px_28px_rgba(0,0,0,0.18)]"
        >
          <DropdownMenu.Label className="px-3 pt-1.5 pb-1 text-[11px] font-medium text-fg-3">
            League
          </DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={league.id} onValueChange={pick}>
            {LEAGUE_IDS.map((id) => {
              const l = LEAGUES[id]
              const note = downloads && menuNote(leagueHolds(l, downloadOf(downloads, id)))
              // The second line names the player's page where the item opens it, in the full
              // name's place, so the item keeps its size.
              const opens = onOpenPage ? switchLine(offered, league.id, id) : null
              return (
                <DropdownMenu.RadioItem
                  key={id}
                  value={id}
                  title={opens ? `Opens ${opens} in ${l.name}` : undefined}
                  className={cn(
                    'flex h-12 cursor-pointer items-center gap-3 pr-3 pl-3 outline-none select-none',
                    'data-[highlighted]:bg-hover'
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="flex size-9 shrink-0 items-center justify-center rounded-[var(--lg-pill)] bg-panel-2 shadow-[0_0_0_1px_var(--line-2)]"
                  >
                    <Mark id={id} size={26} monogram />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                    <span className="leading-none font-semibold text-fg">{l.name}</span>
                    <span
                      className={cn(
                        'truncate text-[11.5px] leading-none',
                        opens ? 'text-fg-2' : 'text-fg-3'
                      )}
                    >
                      {opens ?? l.fullName}
                    </span>
                  </span>
                  {note !== null && (
                    <span className="shrink-0 text-[11px] leading-none text-fg-3">{note}</span>
                  )}
                  <span className="flex size-3.5 shrink-0 items-center justify-center">
                    <DropdownMenu.ItemIndicator>
                      <Check className="size-3.5 text-cobalt" />
                    </DropdownMenu.ItemIndicator>
                  </span>
                </DropdownMenu.RadioItem>
              )
            })}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

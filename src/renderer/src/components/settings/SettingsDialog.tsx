import { useEffect, useState } from 'react'
import { Dialog as DialogPrimitive, RadioGroup } from 'radix-ui'
import { api } from '@/lib/api'
import {
  effectiveMotion,
  INTENSITY_NOTES,
  MOTION_WHAT,
  motionNote,
  resolveAppearance,
  themeNote,
  useAppearance
} from '@/lib/appearance'
import { usePictures } from '@/lib/picturesState'
import { cn } from '@/lib/utils'
import {
  INTENSITY_CHOICES,
  MOTION_CHOICES,
  THEME_CHOICES,
  type IntensityChoice
} from '@shared/appearance'
import { LEAGUE_COLOURS } from '@shared/leagues'

const LABEL: Record<string, string> = {
  light: 'Light',
  grey: 'Grey',
  dark: 'Dark',
  system: 'System',
  subtle: 'Subtle',
  vivid: 'Vivid',
  immersive: 'Immersive',
  full: 'Full',
  reduced: 'Reduced',
  off: 'Off'
}

const THEME_ICON: Record<string, string> = {
  light:
    'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z',
  // Grey: a disc split down the middle, as the canvas drew it.
  grey: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 3v18',
  dark: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  system: 'M3 5h18v11H3zM8 20h8M12 16v4'
}

/**
 * The nav's Settings button: a gear beside the theme toggle, the dialog's trigger, so closing the
 * dialog puts the focus back on it. It takes the theme toggle's shape in the league's style: square
 * in the NBA and the colleges, a pill in the WNBA.
 */
export function SettingsButton({ onOpenData }: { onOpenData: () => void }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <SettingsDialog
      open={open}
      onOpenChange={setOpen}
      onOpenData={() => {
        setOpen(false)
        onOpenData()
      }}
      trigger={
        <button
          type="button"
          title="Settings"
          aria-label="Settings"
          className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--lg-pill)] border border-line bg-panel-2 text-fg-2 hover:bg-hover hover:text-fg"
        >
          <svg
            aria-hidden="true"
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
          </svg>
        </button>
      }
    />
  )
}

/**
 * A row of options as one radio group (Radix): one Tab stop, the arrow keys move and choose, the
 * checked option announced. Radix answers only a change of value, but an option never chosen shows
 * its default checked, so a click (or Space) on the checked option writes it too: that is how the
 * default is pinned.
 */
function Segmented<T extends string>({
  label,
  options,
  value,
  onPick,
  icons
}: {
  label: string
  options: readonly T[]
  value: T
  onPick: (v: T) => void
  icons?: Record<string, string>
}): React.JSX.Element {
  return (
    <RadioGroup.Root
      aria-label={label}
      orientation="horizontal"
      value={value}
      onValueChange={(v) => onPick(v as T)}
      className="inline-flex gap-0.5 justify-self-start rounded-[10px] border border-line-2 bg-panel-2 p-[3px]"
    >
      {options.map((o) => (
        <RadioGroup.Item
          key={o}
          value={o}
          onClick={() => {
            if (o === value) onPick(o)
          }}
          className="flex h-[30px] cursor-pointer items-center gap-[7px] rounded-[7px] px-3.5 font-medium text-fg-2 outline-offset-1 hover:text-fg data-[state=checked]:bg-panel data-[state=checked]:text-fg data-[state=checked]:shadow-[0_1px_2px_var(--shadow-c),0_0_0_1px_var(--line)]"
        >
          {icons && (
            <svg
              aria-hidden="true"
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={icons[o]} />
            </svg>
          )}
          {LABEL[o]}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}

function Switch({
  label,
  on,
  onFlip,
  disabled = false
}: {
  label: string
  on: boolean
  onFlip: () => void
  disabled?: boolean
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onFlip}
      className={cn(
        'relative h-[22px] w-10 shrink-0 cursor-pointer rounded-full p-0 disabled:cursor-not-allowed disabled:opacity-50',
        on ? 'bg-cobalt' : 'bg-line'
      )}
    >
      <span
        className={cn(
          'absolute top-[3px] left-[3px] size-4 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.3)]',
          on && 'translate-x-[18px]'
        )}
      />
    </button>
  )
}

/** A sample team's colours for the intensity previews (a blue and an orange-red, as on the board). */
const SAMPLE = { primary: '#007AC1', alternate: '#EF3B24' }

/** The small hero each intensity shows: a band, a disc, a record and two bars, in its stance. */
function IntensityPreview({ intensity }: { intensity: IntensityChoice }): React.JSX.Element {
  const flood = intensity !== 'subtle'
  const immersive = intensity === 'immersive'
  return (
    <span
      aria-hidden="true"
      className="relative block h-[78px] overflow-hidden rounded-[8px] shadow-[inset_0_0_0_1px_var(--line-2)]"
      style={{
        background: immersive
          ? `color-mix(in oklab, ${SAMPLE.primary} 24%, var(--panel))`
          : 'var(--panel)'
      }}
    >
      <span
        className="relative flex h-[34px] items-center gap-2 overflow-hidden px-2.5"
        style={{
          backgroundColor: flood ? SAMPLE.primary : 'transparent',
          backgroundImage: flood ? 'var(--shine-gloss)' : 'none',
          borderBottom: `2px solid ${flood ? SAMPLE.alternate : SAMPLE.primary}`
        }}
      >
        <span
          className="block size-[22px] rounded-full"
          style={{
            background: flood ? '#FFFFFF' : 'transparent',
            boxShadow: flood ? 'none' : `inset 0 0 0 2px ${SAMPLE.primary}`
          }}
        />
        <span className="flex flex-col gap-1">
          <span
            className="block h-[5px] w-[58px] rounded-[3px]"
            style={{ background: flood ? 'rgba(255,255,255,0.75)' : 'var(--fg-3)' }}
          />
          <span
            className="block h-1 w-9 rounded-[2px] opacity-60"
            style={{ background: flood ? 'rgba(255,255,255,0.75)' : 'var(--fg-3)' }}
          />
        </span>
        <span
          className="ml-auto font-mono text-[12px] font-semibold whitespace-nowrap"
          style={{ color: flood ? '#FFFFFF' : 'var(--fg)' }}
        >
          68–14
        </span>
      </span>
      <span className="flex flex-col gap-[7px] px-2.5 pt-2.5">
        {[82, 58].map((w) => (
          <span key={w} className="flex items-center gap-1.5">
            <span className="block h-1 w-[30px] rounded-[2px] bg-fg-3 opacity-50" />
            <span
              className="block h-[5px] flex-1 overflow-hidden rounded-[3px]"
              style={{
                background: immersive
                  ? `color-mix(in oklab, ${SAMPLE.primary} 22%, var(--panel-2))`
                  : 'var(--panel-2)'
              }}
            >
              <span
                className="block h-full"
                style={{
                  width: `${w}%`,
                  backgroundColor: SAMPLE.primary,
                  backgroundImage: 'var(--shine-gloss)'
                }}
              />
            </span>
          </span>
        ))}
      </span>
    </span>
  )
}

/** One league's chip in its own colours, or in the one Metis style with league styles off. */
function LeagueChip({
  label,
  colour,
  on
}: {
  label: string
  colour: string
  on: boolean
}): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center rounded-[6px] px-2.5 text-[11px] font-bold tracking-[0.04em] uppercase',
        on ? 'text-white' : 'bg-cobalt-soft text-fg'
      )}
      style={on ? { background: `#${colour}` } : undefined}
    >
      {label}
    </span>
  )
}

function Row({
  title,
  note,
  children,
  last = false,
  align = 'center'
}: {
  title: string
  note?: string
  children: React.ReactNode
  last?: boolean
  align?: 'center' | 'start'
}): React.JSX.Element {
  return (
    <div
      className={cn(
        'grid grid-cols-[200px_minmax(0,1fr)] gap-6 py-3.5',
        align === 'start' ? 'items-start' : 'items-center',
        !last && 'border-b border-line-2'
      )}
    >
      <div>
        <div className="font-semibold">{title}</div>
        {note && <div className="mt-0.5 text-[12px] text-fg-3">{note}</div>}
      </div>
      {children}
    </div>
  )
}

/**
 * Settings (D58): one Appearance tab, each choice applied at once and kept in `metis.db`, no Save
 * button. Esc or the cross closes it.
 */
export function SettingsDialog({
  open,
  onOpenChange,
  onOpenData,
  trigger
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onOpenData: () => void
  /** The control that opens it, which takes the focus back when it closes. */
  trigger?: React.ReactNode
}): React.JSX.Element {
  const { stored, system, set, notSaved, dismissNotSaved } = useAppearance()
  // A "Not saved" line belongs to the visit it happened in: closed by Esc, the cross or the Data
  // link (which closes it from outside), the dialog opens again without it.
  useEffect(() => {
    // Opened or closed, the dialog starts clear: a failure heard while it was shut (a save after
    // Esc, the nav's toggle) is not news on the next opening; one while it is open still shows.
    dismissNotSaved()
  }, [open, dismissNotSaved])
  const pictures = usePictures()
  const applied = resolveAppearance(stored, system)
  const motion = effectiveMotion(stored, system)
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-scrim backdrop-blur-[3px]" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="metis-style fixed top-16 left-1/2 z-50 w-[min(780px,calc(100%-48px))] -translate-x-1/2 overflow-hidden rounded-[var(--lg-radius)] bg-panel text-[13px] text-fg shadow-[0_0_0_1px_var(--line),0_28px_72px_var(--shadow-c)]"
        >
          <div className="flex items-center gap-3 pt-[18px] pr-5 pl-7">
            <DialogPrimitive.Title className="m-0 text-[18px] font-[650] tracking-[-0.01em]">
              Settings
            </DialogPrimitive.Title>
            <span className="ml-auto rounded-[4px] border border-line px-[5px] py-px font-mono text-[11px] text-fg-3">
              Esc
            </span>
            <DialogPrimitive.Close
              aria-label="Close settings"
              className="flex size-8 cursor-pointer items-center justify-center rounded-[8px] text-fg-2 hover:bg-hover"
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </DialogPrimitive.Close>
          </div>
          <div
            role="tablist"
            aria-label="Settings sections"
            className="flex gap-1 border-b border-line px-7 pt-1.5"
          >
            <button
              type="button"
              role="tab"
              id="settings-tab-appearance"
              aria-selected="true"
              aria-controls="settings-panel-appearance"
              className="-mb-px h-[38px] border-b-2 border-cobalt px-0.5 font-semibold text-fg"
            >
              Appearance
            </button>
          </div>

          <div
            role="tabpanel"
            id="settings-panel-appearance"
            aria-labelledby="settings-tab-appearance"
            className="max-h-[calc(100vh-220px)] overflow-auto px-7 pt-1 pb-1.5"
          >
            <Row title="Theme" note={themeNote(stored, system)}>
              <Segmented
                label="Theme"
                options={THEME_CHOICES}
                value={stored.theme ?? applied.theme}
                onPick={(theme) => set({ theme })}
                icons={THEME_ICON}
              />
            </Row>

            <Row
              title="Colour intensity"
              note="How far a team's or a league's colours reach on its pages."
              align="start"
            >
              <RadioGroup.Root
                aria-label="Colour intensity"
                orientation="horizontal"
                value={applied.intensity}
                onValueChange={(v) => set({ intensity: v as IntensityChoice })}
                className="grid grid-cols-3 gap-2.5"
              >
                {INTENSITY_CHOICES.map((k) => {
                  const on = k === applied.intensity
                  return (
                    <RadioGroup.Item
                      key={k}
                      value={k}
                      // As in `Segmented`: a click on the shown option writes it.
                      onClick={() => {
                        if (on) set({ intensity: k })
                      }}
                      className={cn(
                        'flex cursor-pointer flex-col gap-2 rounded-[12px] bg-panel px-1.5 pt-1.5 pb-2.5 text-left',
                        on ? 'shadow-[0_0_0_2px_var(--cobalt)]' : 'shadow-[0_0_0_1px_var(--line)]'
                      )}
                    >
                      <IntensityPreview intensity={k} />
                      <span className="flex items-center gap-1.5 px-1 font-semibold">
                        {LABEL[k]}
                        {on && (
                          <svg
                            aria-hidden="true"
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="var(--cobalt)"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M5 12l5 5L20 7" />
                          </svg>
                        )}
                      </span>
                      <span className="px-1 text-[12px] leading-[1.3] text-fg-3">
                        {INTENSITY_NOTES[k]}
                      </span>
                    </RadioGroup.Item>
                  )
                })}
              </RadioGroup.Root>
            </Row>

            <Row title="Shine">
              <div className="flex items-center gap-6">
                <span className="flex-1 text-[12px] text-fg-2">
                  A soft gloss on bars, chips and headers, and one sweep of light when a page opens.
                </span>
                <Switch
                  label="Shine"
                  on={applied.shine}
                  onFlip={() => set({ shine: !applied.shine })}
                />
              </div>
            </Row>

            <Row title="Motion" note={motionNote(stored)}>
              <div className="flex flex-wrap items-center gap-3.5">
                <Segmented
                  label="Motion"
                  options={MOTION_CHOICES}
                  value={motion}
                  onPick={(m) => set({ motion: m })}
                />
                <span className="text-[12px] text-fg-2">{MOTION_WHAT[motion]}</span>
              </div>
            </Row>

            <Row title="League styles">
              <div className="flex items-center gap-6">
                <span className="flex flex-1 flex-wrap items-center gap-2">
                  <LeagueChip
                    label="NBA"
                    colour={LEAGUE_COLOURS.nba.alternate ?? LEAGUE_COLOURS.nba.primary}
                    on={applied.leagueStyles}
                  />
                  <LeagueChip
                    label="WNBA"
                    colour={LEAGUE_COLOURS.wnba.primary}
                    on={applied.leagueStyles}
                  />
                  <LeagueChip
                    label="NCAA"
                    colour={LEAGUE_COLOURS.ncaam.primary}
                    on={applied.leagueStyles}
                  />
                  <span className="text-[12px] text-fg-2">
                    {applied.leagueStyles
                      ? 'Each league in its own type, shape and colours.'
                      : 'One Metis style for every league.'}
                  </span>
                </span>
                <Switch
                  label="League styles"
                  on={applied.leagueStyles}
                  onFlip={() => set({ leagueStyles: !applied.leagueStyles })}
                />
              </div>
            </Row>

            <Row title="Pictures" last>
              <div className="flex items-center gap-6">
                <span className="flex-1 text-[12px] text-fg-2">
                  {pictures.available
                    ? "Team logos and player headshots, fetched from ESPN's image host when first shown and kept on this computer. Off: monograms and initials."
                    : 'This build has no pictures: monograms and initials only.'}
                </span>
                <Switch
                  label="Pictures"
                  on={pictures.on}
                  disabled={!pictures.available}
                  onFlip={() => void api.pictures.set(!pictures.on).catch(() => undefined)}
                />
              </div>
            </Row>
          </div>

          <div className="flex items-center gap-3 border-t border-line bg-panel-2 px-7 py-3 text-[12px] text-fg-3">
            {notSaved ? (
              <span role="alert" className="font-medium text-bad">
                {notSaved}
              </span>
            ) : (
              <span>Each choice applies at once and is kept for every league.</span>
            )}
            <button
              type="button"
              onClick={onOpenData}
              className="ml-auto cursor-pointer font-medium text-fg-2 hover:text-fg"
            >
              Downloads and disk space: Data panel →
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

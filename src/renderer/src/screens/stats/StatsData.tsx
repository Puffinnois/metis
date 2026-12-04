import { useCallback, useEffect, useRef, useState } from 'react'
import { LeagueMark } from '@/components/pictures/LeagueMark'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { api } from '@/lib/api'
import { errorMessage, relativeTime } from '@/lib/format'
import { CREDIT_LEAD, CREDIT_NOTES, CREDIT_TITLE, CREDIT_WHOSE } from '@/lib/stats/credit'
import {
  byTier,
  canUpdate,
  fmtBytes,
  fmtCount,
  leagueState,
  seasonRange,
  STATE_LABELS,
  totals
} from '@/lib/stats/data'
import { usePictures } from '@/lib/picturesState'
import { importLine } from '@/lib/stats/privateImport'
import { cn, scrollToTop } from '@/lib/utils'
import { LEAGUES, leagueOf, type League, type LeagueId } from '@shared/leagues'
import type { PictureCounts } from '@shared/pictures'
import type {
  LeagueDownload,
  LeagueDownloads,
  StatsDataReport,
  StatsFamily,
  StatsStatus
} from '@shared/stats/types'

/** The releases' tiers, shortly: the strip's rows are labelled by them (T1907, the Data board). */
const TIER_SHORT: Record<StatsFamily['tier'], string> = {
  core: 'Core',
  published: 'Published',
  events: 'Events and play by play',
  plays: 'Events and play by play'
}

function FamilyRow({ family, league }: { family: StatsFamily; league: League }): React.JSX.Element {
  return (
    <tr className="border-t border-line align-top">
      <td className="py-1.5 pr-4 text-fg">{family.label}</td>
      <td className="py-1.5 pr-4 text-fg-2">
        {family.filesLoaded > 0
          ? seasonRange(
              family.firstSeason,
              family.lastSeason,
              // A paired league's files are labelled by that league's seasons (D48).
              family.seasonsOf ? leagueOf(family.seasonsOf) : league
            )
          : '–'}
      </td>
      <td className="py-1.5 pr-4 text-right font-mono text-fg-2 tabular-nums">
        {fmtCount(family.filesLoaded)} of {fmtCount(family.filesExpected)}
      </td>
      <td className="py-1.5 pr-4 text-right font-mono text-fg-2 tabular-nums">
        {fmtBytes(family.bytes)}
      </td>
      <td className="py-1.5 pr-4 text-fg-2">
        {family.fetchedAt ? relativeTime(family.fetchedAt) : '–'}
      </td>
      <td className={cn('py-1.5', family.state === 'failed' ? 'text-bad' : 'text-fg-2')}>
        {STATE_LABELS[family.state]}
        {family.lastError && (
          <div className="mt-0.5 max-w-[320px] text-[11.5px] break-words">{family.lastError}</div>
        )}
      </td>
    </tr>
  )
}

/** A league's state as a pill: on, loading, off, paused, or short of room. */
function StatePill({
  download,
  status,
  checking
}: {
  download: LeagueDownload
  status: StatsStatus | null
  checking: boolean
}): React.JSX.Element {
  const [label, tone] = !download.on
    ? ['Off', 'bg-panel-2 text-fg-3']
    : status?.noRoom
      ? ['No room', 'bg-bad-s text-bad']
      : status?.paused
        ? ['Paused', 'bg-warn-s text-warn']
        : status?.busy || checking
          ? ['Loading', 'bg-cobalt-soft text-cobalt']
          : ['On', 'bg-good-s text-good']
  return (
    <span
      data-state-pill={label}
      className={cn('rounded-full px-2.5 py-[3px] text-[11.5px] font-bold', tone)}
    >
      {label}
    </span>
  )
}

/** A Data panel button: 34 px, the primary one filled with ink. */
function PanelButton({
  primary = false,
  className,
  ...props
}: React.ComponentProps<'button'> & { primary?: boolean }): React.JSX.Element {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'h-[34px] cursor-pointer rounded-[var(--lg-pill)] px-3.5 text-[12.5px] font-semibold whitespace-nowrap disabled:cursor-default disabled:opacity-50',
        primary
          ? 'bg-ink text-paper hover:opacity-90'
          : 'border border-line bg-panel text-fg hover:bg-hover',
        className
      )}
    />
  )
}

interface LeagueRead {
  report: StatsDataReport | null
  status: StatsStatus | null
  error: string | null
}

interface LeagueSectionProps {
  league: League
  download: LeagueDownload
  read: LeagueRead
  onTurn: (on: boolean) => void
  onDelete: () => void
  /** "Update now" was pressed, and the league's refresh has not answered yet. */
  checking: boolean
  onUpdate: () => void
  /** Opened on this league (a career strip's offer): scrolled to, its on/off button focused. */
  focused?: boolean
  onFocused?: () => void
}

/** One league: whether it downloads, what it is doing, its disk, and its releases by tier. */
function LeagueSection({
  league,
  download,
  read,
  onTurn,
  onDelete,
  checking,
  onUpdate,
  focused = false,
  onFocused
}: LeagueSectionProps): React.JSX.Element {
  const { report, status, error } = read
  const { filesLoaded, filesExpected } = totals(report?.families ?? [])
  const paused = status?.paused ?? false
  const section = useRef<HTMLElement>(null)
  const turn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!focused) return
    if (section.current) scrollToTop(section.current, 0, false)
    turn.current?.focus({ preventScroll: true })
    onFocused?.()
  }, [focused, onFocused])
  const progress = download.on && status?.busy ? (status.progress ?? null) : null
  const groups = byTier(report?.families ?? [])
  const failed = groups.some((g) => g.families.some((f) => f.state === 'failed'))
  const [releasesChosen, setReleasesChosen] = useState<boolean | null>(null)
  const releasesOpen = releasesChosen ?? failed
  return (
    <section
      ref={section}
      aria-label={league.name}
      className="rounded-[var(--lg-radius)] border border-line bg-panel px-5 py-4"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex size-11 flex-none items-center justify-center rounded-[10px] bg-panel-2">
          <LeagueMark
            league={league.id}
            name={league.name}
            size={32}
            fallback={
              <span className="text-[9px] font-bold text-fg-2">{league.name.split(' ')[0]}</span>
            }
          />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex items-center gap-2.5">
            <h2 className="m-0 text-[17px] font-[650]">{league.name}</h2>
            <StatePill download={download} status={status} checking={checking} />
          </span>
          <span className="text-[12px] text-fg-3">{league.fullName}</span>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          {canUpdate(download, status) && (
            <PanelButton
              disabled={checking}
              title="Checks the source for new files now, without waiting for the daily refresh"
              onClick={onUpdate}
            >
              Update now
            </PanelButton>
          )}
          {download.on && (paused || status?.busy) && (
            <PanelButton
              onClick={() =>
                void (paused ? api.stats.resume(league.id) : api.stats.pause(league.id))
              }
            >
              {paused ? 'Resume' : 'Pause'}
            </PanelButton>
          )}
          {!download.on && download.hasFile && (
            <PanelButton onClick={onDelete}>Delete its data</PanelButton>
          )}
          <PanelButton ref={turn} primary={!download.on} onClick={() => onTurn(!download.on)}>
            {download.on ? `Turn the ${league.name} off` : `Turn the ${league.name} on`}
          </PanelButton>
        </div>
      </div>
      <p className="mt-3 mb-0 text-[12.5px] text-fg-2">
        {leagueState(download, status, checking)} · {fmtCount(filesLoaded)} of{' '}
        {fmtCount(filesExpected)} files ·{' '}
        {download.hasFile ? fmtBytes(download.fileBytes) : 'nothing'} on disk
      </p>
      {progress && progress.total > 0 && (
        <div
          role="progressbar"
          aria-label={`${league.name} files loaded`}
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.done}
          className="mt-2 h-1.5 max-w-[360px] overflow-hidden rounded-full bg-panel-2"
        >
          <div
            className="h-full rounded-full bg-cobalt"
            style={{ width: `${(100 * progress.done) / progress.total}%` }}
          />
        </div>
      )}
      {!download.on && (
        <p className="mt-2 mb-0 text-[12.5px] text-fg-2">
          {download.hasFile
            ? 'Not refreshed. Its stats stay on this computer until you delete them.'
            : `Not downloaded. Turning it on downloads about ${fmtBytes(league.size.downloadBytes)} and takes about ${fmtBytes(league.size.fileBytes)} on disk.`}
        </p>
      )}
      {status?.noRoom && (
        <p className="mt-2 mb-0 text-[13px] text-bad">
          Not enough disk space to load the {league.name}: it needs{' '}
          {fmtBytes(status.noRoom.neededBytes)}, and {fmtBytes(status.noRoom.freeBytes)} is free.
        </p>
      )}
      {download.on && paused && (
        <p className="mt-2 mb-0 text-[13px] text-fg-2">
          Paused. Nothing downloads until you resume.
        </p>
      )}
      {error && <p className="mt-2 mb-0 text-[13px] text-bad">{error}</p>}
      {groups.length > 0 && (
        // A failed file opens the releases, so its error is in sight, until the reader opens or
        // closes them: their choice holds after that. A toggle the page made itself (its `open`
        // following a failure) matches the open it set, so it is not taken for the reader's.
        <details
          className="group mt-3 border-t border-line pt-2.5"
          open={releasesOpen || undefined}
          onToggle={(e) => {
            if (e.currentTarget.open !== releasesOpen) setReleasesChosen(e.currentTarget.open)
          }}
        >
          <summary className="cursor-pointer text-[12.5px] font-semibold text-fg-2 select-none hover:text-fg">
            Releases ({fmtCount(groups.reduce((n, g) => n + g.families.length, 0))})
          </summary>
          <table className="mt-2 w-full table-fixed text-[12.5px]">
            <thead className="text-left text-[11px] font-semibold tracking-[0.03em] text-fg-3 uppercase">
              <tr>
                <th className="w-[32%] py-1 pr-4 font-semibold">Release</th>
                <th className="w-[18%] py-1 pr-4 font-semibold">Seasons</th>
                <th className="w-[11%] py-1 pr-4 text-right font-semibold">Files</th>
                <th className="w-[13%] py-1 pr-4 text-right font-semibold">Downloaded</th>
                <th className="w-[12%] py-1 pr-4 font-semibold whitespace-nowrap">Last fetched</th>
                <th className="w-[14%] py-1 font-semibold">State</th>
              </tr>
            </thead>
            {groups.map((group, i) => (
              <tbody key={group.tier}>
                {(i === 0 || TIER_SHORT[group.tier] !== TIER_SHORT[groups[i - 1].tier]) && (
                  <tr>
                    <th
                      colSpan={6}
                      title={group.label}
                      className="pt-3 pb-1 text-left text-[11.5px] font-bold text-fg"
                    >
                      {TIER_SHORT[group.tier]}
                    </th>
                  </tr>
                )}
                {group.families.map((family) => (
                  <FamilyRow key={family.release} family={family} league={league} />
                ))}
              </tbody>
            ))}
          </table>
        </details>
      )}
      {report?.privateImport && (
        <div className="mt-4">
          <h3 className="text-[12.5px] font-medium text-fg-2">
            Private to this copy: {report.privateImport.label}
          </h3>
          <p className="mt-1 text-[12.5px] text-fg-3">
            Read from {report.privateImport.folder} at each refresh; nothing is downloaded for it.
          </p>
          {report.privateImport.files.length === 0 ? (
            <p className="mt-1.5 text-[12.5px] text-fg-2">No file imported yet.</p>
          ) : (
            <table className="mt-1.5 w-full table-fixed text-[12.5px]">
              <thead className="text-left text-[11px] font-normal text-fg-3">
                <tr>
                  <th className="w-[30%] py-1 pr-4 font-normal">File</th>
                  <th className="w-[24%] py-1 pr-4 font-normal">Taken as</th>
                  <th className="w-[18%] py-1 pr-4 font-normal">Date from</th>
                  <th className="w-[10%] py-1 pr-4 text-right font-normal">Rows</th>
                  <th className="w-[18%] py-1 font-normal">State</th>
                </tr>
              </thead>
              <tbody>
                {report.privateImport.files.map(importLine).map((f) => (
                  <tr key={f.file} className="border-t border-line align-top">
                    <td className="truncate py-1 pr-4" title={f.file}>
                      {f.file}
                    </td>
                    <td className="py-1 pr-4 text-fg-2 tabular-nums">{f.date}</td>
                    <td className="py-1 pr-4">{f.from}</td>
                    <td className="py-1 pr-4 text-right text-fg-2 tabular-nums">{f.rows}</td>
                    <td className={cn('py-1', f.state === 'Refused' && 'text-bad')}>
                      {f.state}
                      {f.reason && <div className="text-[11.5px] text-fg-3">{f.reason}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  )
}

/** One of the page's figures: its label over its value. */
function Figure({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1" data-figure={label}>
      <span className="text-[11px] font-semibold tracking-[0.03em] text-fg-3 uppercase">
        {label}
      </span>
      <span className="font-mono text-[22px] leading-none font-semibold text-fg tabular-nums">
        {value}
      </span>
    </div>
  )
}

/** The pictures' cache (D57): how full it is, and a way to empty it. */
function PicturesCard({
  counts,
  on,
  onClear
}: {
  counts: PictureCounts
  on: boolean
  onClear: () => void
}): React.JSX.Element {
  const share = counts.capBytes > 0 ? Math.min(1, counts.cacheBytes / counts.capBytes) : 0
  return (
    <section
      aria-label="Pictures"
      className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[var(--lg-radius)] border border-line bg-panel px-5 py-4"
    >
      <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
        <h2 className="m-0 text-[15px] font-[650]">Pictures</h2>
        <span className="text-[12.5px] text-fg-2">
          {fmtBytes(counts.cacheBytes)} of {fmtBytes(counts.capBytes)} ·{' '}
          {fmtCount(counts.cacheFiles)} logos and headshots kept
          {on ? '' : ' · pictures are off'}
        </span>
        <div
          role="meter"
          aria-label="Pictures kept"
          aria-valuemin={0}
          aria-valuemax={counts.capBytes}
          aria-valuenow={counts.cacheBytes}
          className="h-1.5 max-w-[360px] overflow-hidden rounded-full bg-panel-2"
        >
          <div className="h-full rounded-full bg-cobalt" style={{ width: `${100 * share}%` }} />
        </div>
      </div>
      <PanelButton disabled={counts.cacheFiles === 0} onClick={onClear}>
        Clear pictures
      </PanelButton>
    </section>
  )
}

const EMPTY: LeagueRead = { report: null, status: null, error: null }

/**
 * Every league's data, whichever is on screen (D35): whether it downloads, what is loaded and how big
 * it is, a way to pause a load or turn a league off, deleting a league's file as its own confirmed
 * action, and where the data comes from: the credit the dataset's licence asks for.
 */
export function StatsData({
  focus = null,
  onFocused
}: {
  /** The league to open on: its section scrolled to once every section has its size. */
  focus?: LeagueId | null
  onFocused?: () => void
} = {}): React.JSX.Element {
  const [downloads, setDownloads] = useState<LeagueDownloads | null>(null)
  const [reads, setReads] = useState<Partial<Record<LeagueId, LeagueRead>>>({})
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<LeagueId | null>(null)
  const [pictures, setPictures] = useState<PictureCounts | null>(null)
  const picturesOn = usePictures().on
  // Leagues whose "Update now" was pressed: until the league's refresh first reports, its line says
  // it is checking and the button holds, so a second press starts nothing.
  const [checking, setChecking] = useState<ReadonlySet<LeagueId>>(new Set())
  const settled = useCallback((league: LeagueId) => {
    setChecking((c) => {
      if (!c.has(league)) return c
      const next = new Set(c)
      next.delete(league)
      return next
    })
  }, [])
  const updateNow = useCallback(
    (league: LeagueId) => {
      setChecking((c) => new Set(c).add(league))
      // A refresh that started says so through `onChanged` (a step done, or its end). One that did
      // not (the league turned off, paused or loading meanwhile) has nothing more to say.
      void api.stats.refreshNow(league).then(
        (started) => !started && settled(league),
        (err) => {
          settled(league)
          setError(errorMessage(err))
        }
      )
    },
    [settled]
  )

  const readLeague = useCallback((league: LeagueId) => {
    void Promise.all([api.stats.data(league), api.stats.status(league)]).then(
      ([report, status]) => setReads((r) => ({ ...r, [league]: { report, status, error: null } })),
      (err) => setReads((r) => ({ ...r, [league]: { ...EMPTY, error: errorMessage(err) } }))
    )
  }, [])
  const readDownloads = useCallback(() => {
    void api.leagues
      .downloads()
      .then(setDownloads)
      .catch((err) => setError(errorMessage(err)))
  }, [])

  useEffect(() => {
    // The pictures' cache, read once: a missing answer only leaves its card out.
    void api.pictures
      ?.counts()
      .then(setPictures)
      .catch(() => setPictures(null))
  }, [])
  useEffect(() => {
    readDownloads()
    for (const league of Object.values(LEAGUES)) readLeague(league.id)
    return api.stats.onChanged((changed) => {
      readDownloads()
      readLeague(changed)
      settled(changed)
    })
  }, [readDownloads, readLeague, settled])

  const settle = (league: LeagueId, change: Promise<LeagueDownloads>): void => {
    void change
      .then((d) => {
        setDownloads(d)
        readLeague(league)
      })
      .catch((err) => setError(errorMessage(err)))
  }

  if (error) return <div className="py-20 text-center text-[13px] text-bad">{error}</div>
  if (!downloads) return <div className="py-20" />

  // The sections above grow as their reads come in, so the one asked for is scrolled to after.
  const sized = downloads.leagues.every((d) => reads[d.league] !== undefined)
  const used = downloads.leagues.reduce((sum, d) => sum + d.fileBytes, 0)
  const doomed = deleting ? downloads.leagues.find((d) => d.league === deleting) : undefined
  const updatable = downloads.leagues.filter((d) => canUpdate(d, reads[d.league]?.status ?? null))
  return (
    // The app's own screen in its own style, whatever league is on screen (T1904's scope).
    <div className="metis-style mx-auto flex w-full max-w-[1080px] flex-col gap-4 px-8 pt-7 pb-10">
      <header className="flex flex-wrap items-end gap-x-10 gap-y-4 pb-2">
        <div className="flex flex-col gap-1.5">
          <h1 className="lg-display m-0 text-[28px] leading-none font-bold">Data</h1>
          <p className="m-0 text-[13px] text-fg-2">
            Every league’s stats on this computer. Each refreshes at launch and every six hours.
          </p>
        </div>
        <div className="flex gap-8">
          <Figure label="Stats files" value={fmtBytes(used)} />
          {pictures && <Figure label="Pictures" value={fmtBytes(pictures.cacheBytes)} />}
          {downloads.freeBytes !== null && (
            <Figure label="Free on this disk" value={fmtBytes(downloads.freeBytes)} />
          )}
        </div>
        {updatable.length > 1 && (
          <PanelButton
            primary
            className="ml-auto"
            disabled={updatable.every((d) => checking.has(d.league))}
            title="Checks every league that is on for new files now"
            onClick={() => updatable.forEach((d) => updateNow(d.league))}
          >
            Update all
          </PanelButton>
        )}
      </header>
      {downloads.leagues.map((download) => (
        <LeagueSection
          key={download.league}
          league={leagueOf(download.league)}
          download={download}
          read={reads[download.league] ?? EMPTY}
          onTurn={(on) =>
            settle(download.league, api.leagues.setDownloads({ [download.league]: on }))
          }
          onDelete={() => setDeleting(download.league)}
          checking={checking.has(download.league)}
          onUpdate={() => updateNow(download.league)}
          focused={sized && focus === download.league}
          onFocused={onFocused}
        />
      ))}
      {pictures && (
        <PicturesCard
          counts={pictures}
          on={picturesOn}
          onClear={() =>
            void api.pictures
              .clear()
              .then(setPictures)
              .catch((err) => setError(errorMessage(err)))
          }
        />
      )}
      <Dialog open={doomed !== undefined} onOpenChange={(open) => !open && setDeleting(null)}>
        {doomed && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete the {leagueOf(doomed.league).name}’s data?</DialogTitle>
              <DialogDescription>
                This removes {leagueOf(doomed.league).statsFile} ({fmtBytes(doomed.fileBytes)}) from
                this computer. Turning the {leagueOf(doomed.league).name} on again downloads it all
                again.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleting(null)}>
                Keep it
              </Button>
              <Button
                onClick={() => {
                  setDeleting(null)
                  settle(doomed.league, api.leagues.deleteFile(doomed.league))
                }}
              >
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
      <section aria-label={CREDIT_TITLE} className="mt-4 max-w-[760px] text-[12px] text-fg-3">
        <h2 className="text-[12.5px] font-medium text-fg-2">{CREDIT_TITLE}</h2>
        <p className="mt-1.5">
          {CREDIT_LEAD.map((s, i) =>
            typeof s === 'string' ? (
              s
            ) : (
              <a key={i} href={s.url} target="_blank" rel="noreferrer" className="underline">
                {s.text}
              </a>
            )
          )}
        </p>
        <dl className="mt-2 space-y-1">
          {CREDIT_WHOSE.map((w) => (
            <div key={w.label}>
              <dt className="inline text-fg-2">{w.label}: </dt>
              <dd className="inline">{w.text}</dd>
            </div>
          ))}
        </dl>
        {CREDIT_NOTES.map((note) => (
          <p key={note} className="mt-2">
            {note}
          </p>
        ))}
      </section>
    </div>
  )
}

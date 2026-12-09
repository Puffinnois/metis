import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { LeagueMark } from '@/components/pictures/LeagueMark'
import { PlayerHeadshot } from '@/components/pictures/PlayerHeadshot'
import { TeamLogo } from '@/components/pictures/TeamLogo'
import { api } from '@/lib/api'
import { usePictures } from '@/lib/picturesState'
import { useLeague } from '@/lib/stats/league'
import type { PictureCounts } from '@shared/pictures'
import type { StatsIndexedPlayer, StatsTeam } from '@shared/stats/types'

/**
 * Dev mode's look at the pictures (T1903): the logo and headshot components at the sizes the app
 * draws, their fallbacks and tiles, and this session's fetch counts. The screens place them in
 * T1905 to T1907; until then this is where they are seen. Ctrl+Shift+P opens it.
 */

const SIZES = [24, 32, 48, 96, 160]

/** Sample colour pairs for the hard cases, typed here until T1902's module gives each team its own. */
const SAMPLES = [
  { label: 'Black', color: '#000000', alternate: '#c4ced4' },
  { label: 'Yellow', color: '#fdbb30', alternate: '#002d62' },
  { label: 'Navy', color: '#0e2240', alternate: '#fec524' },
  { label: 'Blue', color: '#007ac1', alternate: '#ef3b24' }
]

function Section({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-cond text-[13px] font-bold tracking-[0.08em] text-fg-2 uppercase">
        {title}
      </h3>
      <div className="flex flex-wrap items-end gap-3">{children}</div>
    </section>
  )
}

export function PicturesGallery({ onClose }: { onClose: () => void }): React.JSX.Element {
  const league = useLeague()
  const pictures = usePictures()
  const [teams, setTeams] = useState<StatsTeam[]>([])
  const [players, setPlayers] = useState<StatsIndexedPlayer[]>([])
  const [counts, setCounts] = useState<PictureCounts | null>(null)

  useEffect(() => {
    let live = true
    void api.stats
      .seasons(league.id)
      .then((seasons) => {
        if (!live) return
        const last = seasons.reduce((a, s) => (s.season > (a?.season ?? 0) ? s : a), seasons[0])
        setTeams((last?.teams ?? []).slice(0, 30))
      })
      .catch(() => setTeams([]))
    void api.stats
      .playerIndex(league.id)
      .then((index) => {
        if (!live) return
        const last = Math.max(0, ...index.map((p) => p.lastSeason))
        setPlayers(index.filter((p) => p.lastSeason === last).slice(0, 24))
      })
      .catch(() => setPlayers([]))
    return () => {
      live = false
    }
  }, [league.id])

  useEffect(() => {
    const read = (): void => {
      void api.pictures
        .counts()
        .then(setCounts)
        .catch(() => undefined)
    }
    read()
    const timer = setInterval(read, 1000)
    return () => clearInterval(timer)
  }, [])

  const first = teams[0]
  const star = players[0]
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- A click on the scrim is a pointer shortcut; the Close button and Ctrl+Shift+P close it by key.
    <div
      data-dev-overlay=""
      data-pictures-gallery=""
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-auto bg-scrim p-6"
      onClick={onClose}
    >
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Only stops a click inside the panel from reaching the scrim. */}
      <div
        className="flex w-full max-w-[1100px] flex-col gap-5 rounded-lg border border-line bg-panel p-5 text-fg shadow-[0_12px_40px_var(--shadow-c)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <LeagueMark league={league.id} name={league.name} size={28} />
          <h2 className="text-[16px] font-semibold">Pictures</h2>
          <span className="text-[12px] text-fg-3">
            {pictures.available
              ? pictures.on
                ? 'On'
                : 'Off in Settings'
              : 'This build ships without pictures'}
          </span>
          {pictures.available && (
            <button
              type="button"
              className="rounded-md border border-line px-2.5 py-1 text-[12px] hover:bg-hover"
              onClick={() => void api.pictures.set(!pictures.on)}
            >
              {pictures.on ? 'Turn pictures off' : 'Turn pictures on'}
            </button>
          )}
          {pictures.available && (
            <button
              type="button"
              className="rounded-md border border-line px-2.5 py-1 text-[12px] hover:bg-hover"
              onClick={() => void api.pictures.clear().then(setCounts)}
            >
              Clear pictures
            </button>
          )}
          <button
            type="button"
            aria-label="Close"
            className="ml-auto rounded-md p-1 hover:bg-hover"
            onClick={onClose}
          >
            <X className="size-4" />
          </button>
        </div>

        {counts && (
          <p data-picture-counts="" className="font-mono text-[11.5px] text-fg-2">
            requests {counts.requests} · ok {counts.ok} · unchanged {counts.notModified} · not found{' '}
            {counts.notFound} · refused {counts.refused} · redirected {counts.redirected} · broken{' '}
            {counts.broken} · failed {counts.failed} · not allowed {counts.notAllowed} · in{' '}
            {(counts.bytesIn / 1e6).toFixed(2)} MB · shortest gap {counts.shortestGapMs ?? '–'} ms ·
            served {counts.served} · fallbacks {counts.fallbacks} · cache {counts.cacheFiles} files,{' '}
            {(counts.cacheBytes / 1e6).toFixed(2)} of {(counts.capBytes / 1e6).toFixed(0)} MB ·
            evicted {counts.evicted}
            {counts.heldUntil && ` · held until ${counts.heldUntil}`}
            {counts.stopped && ' · stopped: the folder cannot be written'}
          </p>
        )}

        {first && (
          <Section title={`Sizes: ${first.name}`}>
            {SIZES.map((s) => (
              <TeamLogo
                key={s}
                league={league.id}
                teamId={first.id}
                name={first.name}
                code={first.code}
                size={s}
              />
            ))}
          </Section>
        )}
        {star && (
          <Section title={`Sizes: ${star.name}`}>
            {SIZES.map((s) => (
              <PlayerHeadshot
                key={s}
                league={league.id}
                playerId={star.id}
                name={star.name}
                size={s}
              />
            ))}
          </Section>
        )}

        <Section title="Logos at a row's size and a page's">
          {teams.map((t) => (
            <span key={t.id} className="flex items-end gap-1">
              <TeamLogo league={league.id} teamId={t.id} name={t.name} code={t.code} size={24} />
              <TeamLogo league={league.id} teamId={t.id} name={t.name} code={t.code} size={48} />
            </span>
          ))}
        </Section>

        <Section title="Headshots at a row's size and a page's">
          {players.map((p) => (
            <span key={p.id} className="flex items-end gap-1">
              <PlayerHeadshot league={league.id} playerId={p.id} name={p.name} size={24} />
              <PlayerHeadshot league={league.id} playerId={p.id} name={p.name} size={48} />
            </span>
          ))}
        </Section>

        <Section title="Logos on their own colour: the tile">
          {SAMPLES.map((c, i) => {
            const t = teams[i]
            return (
              <span
                key={c.label}
                className="flex items-center gap-3 rounded-md px-4 py-3"
                style={{ background: c.color, boxShadow: `inset 0 -3px 0 ${c.alternate}` }}
              >
                <TeamLogo
                  league={league.id}
                  teamId={t?.id ?? null}
                  name={t?.name ?? c.label}
                  code={t?.code}
                  size={88}
                  color={c.color}
                  alternate={c.alternate}
                  tile
                />
                <TeamLogo
                  league={league.id}
                  teamId={t?.id ?? null}
                  name={t?.name ?? c.label}
                  code={t?.code}
                  size={46}
                  color={c.color}
                  alternate={c.alternate}
                  tile
                />
              </span>
            )
          })}
        </Section>

        <Section title="Fallbacks: no logo, no headshot (sample colours)">
          <TeamLogo
            league={league.id}
            teamId={null}
            name="Seattle SuperSonics"
            code="SEA"
            size={46}
            color="#00653a"
            alternate="#ffc200"
          />
          <TeamLogo
            league={league.id}
            teamId={null}
            name="Texas A&M-Corpus Christi Islanders"
            code="AMCC"
            size={46}
            color="#0067c5"
            alternate="#007f3e"
          />
          <TeamLogo league={league.id} teamId={null} name="College with no colour" size={46} />
          {SAMPLES.map((c) => (
            <TeamLogo
              key={c.label}
              league={league.id}
              teamId={null}
              name={c.label}
              code={c.label.slice(0, 3)}
              size={46}
              color={c.color}
              alternate={c.alternate}
            />
          ))}
          <TeamLogo
            league={league.id}
            teamId="999999999"
            name="An id with no address"
            code="NONE"
            size={46}
          />
          <PlayerHeadshot
            league={league.id}
            playerId={null}
            name="Luguentz Dort"
            size={46}
            color="#007ac1"
          />
          <PlayerHeadshot
            league={league.id}
            playerId="999999999"
            name="Kentavious Caldwell-Pope"
            size={46}
          />
          <PlayerHeadshot
            league={league.id}
            playerId={null}
            name="Shai Gilgeous-Alexander"
            size={24}
          />
          {SAMPLES.map((c) => (
            <PlayerHeadshot
              key={c.label}
              league={league.id}
              playerId={null}
              name={`${c.label} Player`}
              size={46}
              color={c.color}
            />
          ))}
          {star && first && (
            <PlayerHeadshot
              league={league.id}
              playerId={star.id}
              name={star.name}
              size={88}
              badge={
                <TeamLogo
                  league={league.id}
                  teamId={first.id}
                  name={first.name}
                  code={first.code}
                  size={28}
                  tile
                />
              }
            />
          )}
        </Section>
      </div>
    </div>
  )
}

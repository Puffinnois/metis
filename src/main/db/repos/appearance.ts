import type { AppearancePatch, StoredAppearance } from '@shared/appearance'
import type { Db } from '../connection'

interface Row {
  theme: string | null
  intensity: string | null
  shine: number | null
  motion: string | null
  league_styles: number | null
}

const flag = (v: number | null): boolean | null => (v === null ? null : v === 1)

/** The Appearance options as kept (D58); each null until chosen. */
export function readAppearance(db: Db): StoredAppearance {
  const row = db
    .prepare('SELECT theme, intensity, shine, motion, league_styles FROM appearance WHERE id = 1')
    .get() as Row | undefined
  return {
    theme: (row?.theme ?? null) as StoredAppearance['theme'],
    intensity: (row?.intensity ?? null) as StoredAppearance['intensity'],
    shine: flag(row?.shine ?? null),
    motion: (row?.motion ?? null) as StoredAppearance['motion'],
    leagueStyles: flag(row?.league_styles ?? null)
  }
}

/** Keeps the options in `patch` (already checked by `cleanPatch`), the others as they were. */
export function writeAppearance(db: Db, patch: AppearancePatch): StoredAppearance {
  const columns: [string, string | number][] = []
  if (patch.theme !== undefined) columns.push(['theme', patch.theme])
  if (patch.intensity !== undefined) columns.push(['intensity', patch.intensity])
  if (patch.shine !== undefined) columns.push(['shine', patch.shine ? 1 : 0])
  if (patch.motion !== undefined) columns.push(['motion', patch.motion])
  if (patch.leagueStyles !== undefined) columns.push(['league_styles', patch.leagueStyles ? 1 : 0])
  if (columns.length > 0) {
    db.prepare(
      `UPDATE appearance SET ${columns.map(([c]) => `${c} = ?`).join(', ')} WHERE id = 1`
    ).run(...columns.map(([, v]) => v))
  }
  return readAppearance(db)
}

import type { LeagueId } from './leagues'

/**
 * Pictures (D57): team and league logos and player headshots, fetched by each user's app from ESPN's
 * image host, kept resized in the data folder and served to the renderer through the app's own
 * protocol. This file holds what both sides share: the address a picture is asked for by, its sizes,
 * and the switch.
 */

/** Set by the build (`electron.vite.config.ts`): false ships an app that fetches and shows no picture. */
declare const __METIS_PICTURES__: boolean | undefined

/**
 * The build flag D57 asks for: false ships without pictures, within a day, by building with
 * `METIS_PICTURES=off`. The fetcher then never starts, the Settings switch reads off and cannot be
 * turned on, and every logo and headshot draws its fallback. Tests run without the build's value and
 * see it on.
 */
export const PICTURES_IN_BUILD: boolean =
  typeof __METIS_PICTURES__ === 'undefined' ? true : __METIS_PICTURES__

/** The app's own scheme for pictures: `metis-image://team/nba/1610612747?s=s`. */
export const PICTURE_SCHEME = 'metis-image'

/** What a picture shows: a team's logo, a player's headshot, a league's own mark. */
export type PictureKind = 'team' | 'player' | 'league'
export const PICTURE_KINDS: readonly PictureKind[] = ['team', 'player', 'league']

/**
 * The sizes kept, each the longer side in pixels: a row's 24 to 32 px at twice that, a page's discs
 * up to 80 px at twice that, and a hero's 160 px at twice that. The browser scales the nearest
 * one down to what it draws.
 */
export const PICTURE_SIZES = { s: 64, m: 160, l: 320 } as const
export type PictureSize = keyof typeof PICTURE_SIZES
export const PICTURE_SIZE_IDS = Object.keys(PICTURE_SIZES) as PictureSize[]

/** The smallest kept size that covers `px` CSS pixels at the screen's density. */
export function pictureSizeFor(px: number, density = 1): PictureSize {
  const need = px * Math.max(1, density)
  for (const id of PICTURE_SIZE_IDS) if (PICTURE_SIZES[id] >= need) return id
  return 'l'
}

/** The address the renderer asks for a picture by; the main process finds the image behind it. */
export function pictureAddress(
  kind: PictureKind,
  league: LeagueId,
  id: string,
  size: PictureSize
): string {
  return `${PICTURE_SCHEME}://${kind}/${league}/${encodeURIComponent(id)}?s=${size}`
}

export interface PictureRequest {
  kind: PictureKind
  league: LeagueId
  id: string
  size: PictureSize
}

/** The parts of a picture's address, or null for one this app did not make. */
export function parsePictureAddress(
  address: string,
  leagues: readonly string[]
): PictureRequest | null {
  let url: URL
  try {
    url = new URL(address)
  } catch {
    return null
  }
  if (url.protocol !== `${PICTURE_SCHEME}:`) return null
  const kind = url.hostname as PictureKind
  const [league, rawId, ...rest] = url.pathname.replace(/^\//, '').split('/')
  const size = (url.searchParams.get('s') ?? 's') as PictureSize
  if (!PICTURE_KINDS.includes(kind) || !leagues.includes(league) || rest.length > 0) return null
  if (!(size in PICTURE_SIZES)) return null
  let id: string
  try {
    id = decodeURIComponent(rawId ?? '')
  } catch {
    return null
  }
  // Ids are numbers in every league (an ESPN-only player's is negative); a league's mark has none.
  if (kind === 'league' ? id !== '' : !/^-?\d{1,20}$/.test(id)) return null
  return { kind, league: league as LeagueId, id, size }
}

/** The switch as the renderer reads it. */
export interface PicturesState {
  /** Pictures are shown: the user's setting, and the build has them. */
  on: boolean
  /** This build can show pictures (`PICTURES_IN_BUILD`); false, the setting cannot be turned on. */
  available: boolean
}

/** The fetches of this session and the cache on disk, for the dev panel and the checks. */
export interface PictureCounts {
  /** Requests sent to the image host, by outcome. */
  requests: number
  ok: number
  /** A kept picture asked for again after 30 days and unchanged (304). */
  notModified: number
  notFound: number
  refused: number
  redirected: number
  broken: number
  failed: number
  /** Addresses never sent: not on the image host, or not an image path. */
  notAllowed: number
  /** Bytes received from the image host. */
  bytesIn: number
  /** The shortest time between two requests' starts, ms; null before two. */
  shortestGapMs: number | null
  /** Pictures answered from the cache, and answered with nothing (no address, a known miss, off). */
  served: number
  fallbacks: number
  cacheFiles: number
  cacheBytes: number
  capBytes: number
  evicted: number
  /** Set when the host refused and fetching is held until then (an ISO time). */
  heldUntil: string | null
  /** The pictures folder could not be read or written: nothing more is fetched this session. */
  stopped: boolean
}

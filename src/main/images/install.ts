import { app, protocol } from 'electron'
import type { Db } from '@main/db/connection'
import { getSetting, setSetting } from '@main/db/repos/settings'
import type { LeagueControl } from '@main/stats/leagueControl'
import { LEAGUE_IDS, leagueOf } from '@shared/leagues'
import {
  parsePictureAddress,
  PICTURE_SCHEME,
  PICTURES_IN_BUILD,
  type PicturesState
} from '@shared/pictures'
import { createImageCache } from './cache'
import { createImageFetcher } from './fetch'
import { createPacer, IMAGE_CONCURRENCY, IMAGE_GAP_MS } from './pacer'
import { createPictures, SETTING_PICTURES, type Pictures } from './pictures'
import { resizeWithElectron } from './resize'
import { imagesDir, userAgent } from './userAgent'

/**
 * The app's own scheme for pictures, registered before the app is ready as Electron requires. A
 * standard, secure scheme, so the page's content security policy can name it in `img-src` alone: no
 * remote host is added to the policy.
 */
export function registerPictureScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: PICTURE_SCHEME, privileges: { standard: true, secure: true } }
  ])
}

export interface InstallPicturesDeps {
  db: Db
  dataDir: string
  leagues: LeagueControl
  onState: (state: PicturesState) => void
  log?: (message: string, err?: unknown) => void
}

/** Starts the cache and answers the scheme. Without pictures in the build, every answer is none. */
export function installPictures(deps: InstallPicturesDeps): Pictures {
  const log = deps.log ?? ((message, err) => console.warn(message, err ?? ''))
  const pacer = createPacer({ concurrency: IMAGE_CONCURRENCY, gapMs: IMAGE_GAP_MS })
  // Read through `pictures` once it exists: nothing is fetched with pictures off.
  let fetching = (): boolean => false
  const cache = createImageCache({
    dir: imagesDir(deps.dataDir),
    fetcher: createImageFetcher({ userAgent: userAgent(app.getVersion()) }),
    resize: resizeWithElectron,
    pacer,
    fetching: () => fetching(),
    log
  })
  // Without pictures in the build the folder is never made or read. A folder that cannot be read or
  // written stops fetching for the session (`cache.ts`); the screens draw their fallbacks.
  const ready = PICTURES_IN_BUILD ? cache.init() : Promise.resolve()
  const pictures = createPictures({
    inBuild: PICTURES_IN_BUILD,
    getSetting: () => getSetting(deps.db, SETTING_PICTURES),
    setSetting: (value) => setSetting(deps.db, SETTING_PICTURES, value),
    cache,
    addresses: async (league, kind, ids) => {
      await ready
      return deps.leagues.reads(league).pictureAddresses(kind, ids)
    },
    league: (id) => leagueOf(id).pictures,
    onState: deps.onState,
    shortestGap: () => pacer.shortestGap(),
    log
  })
  fetching = () => pictures.state().on
  protocol.handle(PICTURE_SCHEME, async (request) => {
    const asked = parsePictureAddress(request.url, LEAGUE_IDS)
    const bytes = asked ? await ready.then(() => pictures.serve(asked)) : null
    // No picture is an empty answer, not a 404: the image fails to decode, the component shows its
    // fallback, and the console is not filled with a failed load for every team without a logo.
    if (!bytes) {
      return new Response(null, {
        status: 200,
        headers: { 'content-type': 'image/png', 'cache-control': 'no-store' }
      })
    }
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: { 'content-type': 'image/png', 'cache-control': 'no-store' }
    })
  })
  return pictures
}

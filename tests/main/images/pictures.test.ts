import { describe, expect, it, vi } from 'vitest'
import type { ImageCache } from '@main/images/cache'
import { createPictures, LOGOS_AFTER_MS, type PicturesDeps } from '@main/images/pictures'
import type { LeagueId } from '@shared/leagues'
import type { PictureRequest } from '@shared/pictures'

/** A cache that answers bytes for every address, and records what it was asked. */
function fakeCache(kept: string[] = []): ImageCache & { asked: string[] } {
  const asked: string[] = []
  return {
    asked,
    init: async () => undefined,
    get: vi.fn(async (url: string) => {
      asked.push(url)
      return Buffer.from(url)
    }),
    has: (url) => kept.includes(url),
    clearPending: vi.fn(),
    flushed: async () => undefined,
    counts: () => ({
      requests: 0,
      ok: 0,
      notFound: 0,
      refused: 0,
      broken: 0,
      failed: 0,
      bytesIn: 0,
      cacheFiles: 0,
      cacheBytes: 0,
      capBytes: 0,
      evicted: 0,
      heldUntil: null
    })
  }
}

function setup(over: Partial<PicturesDeps> = {}): {
  deps: PicturesDeps
  settings: Map<string, string>
  cache: ReturnType<typeof fakeCache>
  timers: Array<() => void>
} {
  const settings = new Map<string, string>()
  const cache = fakeCache()
  const timers: Array<() => void> = []
  const deps: PicturesDeps = {
    inBuild: true,
    getSetting: () => settings.get('pictures') ?? null,
    setSetting: (v) => settings.set('pictures', v),
    cache,
    addresses: vi.fn(async (_league, kind, ids) =>
      (ids ?? ['10', '20'])
        .filter((id) => id !== '404')
        .map((id) => ({ id, url: `https://a.espncdn.com/${kind}/${id}.png` }))
    ),
    league: (id: LeagueId) => ({
      mark: id === 'nba' ? 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png' : null,
      logosAfterRefresh: id === 'nba' || id === 'wnba'
    }),
    onState: vi.fn(),
    // Timers run when the test says, in order.
    setTimer: (fn) => timers.push(fn),
    clearTimer: () => undefined,
    ...over
  }
  return { deps, settings, cache, timers }
}

const req = (
  kind: PictureRequest['kind'],
  id: string,
  league: LeagueId = 'nba'
): PictureRequest => ({
  kind,
  league,
  id,
  size: 's'
})

describe('the pictures switch (D57, D58)', () => {
  it('is on until turned off, kept as `pictures` in metis.db, and applies at once', async () => {
    const { deps, settings, cache, timers } = setup()
    const p = createPictures(deps)
    expect(p.state()).toEqual({ on: true, available: true })
    expect(p.set(false)).toEqual({ on: false, available: true })
    expect(settings.get('pictures')).toBe('off')
    expect(cache.clearPending).toHaveBeenCalled()
    expect(deps.onState).toHaveBeenCalledWith({ on: false, available: true })
    expect(await p.serve(req('team', '10'))).toBeNull()
    expect(timers).toHaveLength(0)
    expect(cache.asked).toEqual([])
    p.set(true)
    expect(settings.get('pictures')).toBe('on')
  })

  it('cannot be turned on in a build without pictures, which serves none', async () => {
    const { deps, settings, cache } = setup({ inBuild: false })
    const p = createPictures(deps)
    expect(p.state()).toEqual({ on: false, available: false })
    expect(p.set(true)).toEqual({ on: false, available: false })
    expect(settings.has('pictures')).toBe(false)
    expect(await p.serve(req('league', ''))).toBeNull()
    expect(cache.asked).toEqual([])
  })
})

describe('serving a picture', () => {
  it('reads the addresses of a screen’s pictures in one worker request', async () => {
    const { deps, cache, timers } = setup()
    const p = createPictures(deps)
    const all = Promise.all([
      p.serve(req('player', '1')),
      p.serve(req('player', '2')),
      p.serve(req('player', '404'))
    ])
    expect(timers).toHaveLength(1)
    timers.shift()?.()
    const [a, b, none] = await all
    expect(deps.addresses).toHaveBeenCalledTimes(1)
    expect(deps.addresses).toHaveBeenCalledWith('nba', 'player', ['1', '2', '404'])
    expect(a?.toString()).toBe('https://a.espncdn.com/player/1.png')
    expect(b).not.toBeNull()
    // A player with no address draws their initials; nothing is fetched for them.
    expect(none).toBeNull()
    expect(cache.asked).toHaveLength(2)
    // Read once: the next ask needs no worker request.
    expect((await p.serve(req('player', '1')))?.toString()).toContain('/player/1.png')
    expect(deps.addresses).toHaveBeenCalledTimes(1)
    expect(p.counts()).toMatchObject({ served: 3, fallbacks: 1 })
  })

  it('serves a league’s mark from the registry, and none for a league without one', async () => {
    const { deps } = setup()
    const p = createPictures(deps)
    expect((await p.serve(req('league', '')))?.toString()).toContain('leagues/500/nba.png')
    expect(await p.serve(req('league', '', 'ncaam'))).toBeNull()
    expect(deps.addresses).not.toHaveBeenCalled()
  })
})

describe('after a refresh', () => {
  it('reads the league’s addresses again, and fetches a professional league’s logos not yet kept', async () => {
    const { deps, cache, timers } = setup({
      cache: fakeCache(['https://a.espncdn.com/team/10.png'])
    })
    const p = createPictures(deps)
    p.leagueChanged('nba')
    expect(timers).toHaveLength(1)
    timers.shift()?.()
    await vi.waitFor(() => expect(deps.addresses).toHaveBeenCalledWith('nba', 'team', null))
    // Team 10's logo is kept; only team 20's is asked, in the background.
    await vi.waitFor(() =>
      expect((deps.cache as ReturnType<typeof fakeCache>).asked).toEqual([
        'https://a.espncdn.com/team/20.png'
      ])
    )
    expect(cache.asked).toEqual([])
    expect(LOGOS_AFTER_MS).toBe(30_000)
  })

  it('leaves the colleges’ logos to be fetched when first shown', () => {
    const { deps, timers } = setup()
    createPictures(deps).leagueChanged('ncaam')
    expect(timers).toHaveLength(0)
  })
})

import { describe, expect, it, vi } from 'vitest'
import type { ImageCache } from '@main/images/cache'
import { createPictures, LOGO_READ_TIMEOUT_MS, type PicturesDeps } from '@main/images/pictures'
import { PICTURE_IDS_MAX } from '@main/stats/pictureReads'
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
    clear: vi.fn(async () => undefined),
    flushed: async () => undefined,
    counts: () => ({
      requests: 0,
      ok: 0,
      notModified: 0,
      notFound: 0,
      refused: 0,
      redirected: 0,
      broken: 0,
      failed: 0,
      notAllowed: 0,
      bytesIn: 0,
      cacheFiles: 0,
      cacheBytes: 0,
      capBytes: 0,
      evicted: 0,
      heldUntil: null,
      stopped: false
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
      ids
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

const teams = async (): Promise<{ id: string; url: string }[]> => [
  { id: '10', url: 'https://a.espncdn.com/team/10.png' },
  { id: '20', url: 'https://a.espncdn.com/team/20.png' }
]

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

  it('fetches nothing when turned off while a picture’s address is read', async () => {
    const { deps, cache, timers } = setup()
    const p = createPictures(deps)
    const pending = p.serve(req('player', '1'))
    p.set(false)
    timers.shift()?.()
    expect(await pending).toBeNull()
    expect(cache.asked).toEqual([])
  })

  it('clears the cache through the bridge, answering the counts after', async () => {
    const { deps, cache } = setup()
    const p = createPictures(deps)
    expect(await p.clear()).toMatchObject({ cacheFiles: 0, cacheBytes: 0 })
    expect(cache.clear).toHaveBeenCalled()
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

  it('reads a board of 1,200 players in turns of 500, marking only the ids of a turn that answered', async () => {
    let call = 0
    const addresses = vi.fn(async (_league: LeagueId, kind: string, ids: string[]) => {
      call += 1
      if (call === 2) throw new Error('the worker closed')
      return ids.map((id) => ({ id, url: `https://a.espncdn.com/${kind}/${id}.png` }))
    })
    const { deps, cache, timers } = setup({ addresses })
    const p = createPictures(deps)
    const ids = Array.from({ length: 1200 }, (_, i) => String(i + 1))
    const all = Promise.all(ids.map((id) => p.serve(req('player', id))))
    timers.shift()?.()
    const got = await all
    expect(addresses.mock.calls.map((c) => c[2].length)).toEqual([500, 500, 200])
    expect(PICTURE_IDS_MAX).toBe(500)
    expect(got.filter((g) => g !== null)).toHaveLength(700)
    expect(cache.asked).toHaveLength(700)
    // The turn that failed marked nothing: its players are read again when next shown.
    const again = p.serve(req('player', '600'))
    timers.shift()?.()
    expect((await again)?.toString()).toContain('/player/600.png')
    expect(addresses).toHaveBeenLastCalledWith('nba', 'player', ['600'])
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
  it('reads a league’s addresses again when its tables change, opening nothing itself', () => {
    const { deps, timers } = setup()
    createPictures(deps).leagueChanged('nba')
    expect(timers).toHaveLength(0)
    expect(deps.addresses).not.toHaveBeenCalled()
  })

  it('queues a professional league’s logos not yet kept, read through the refresh’s own worker', async () => {
    const cache = fakeCache(['https://a.espncdn.com/team/10.png'])
    const { deps } = setup({ cache })
    const read = vi.fn(teams)
    expect(await createPictures(deps).logosAfterRefresh('nba', read)).toBe(1)
    expect(read).toHaveBeenCalledTimes(1)
    // Team 10's logo is kept; only team 20's is asked, in the background.
    expect(cache.asked).toEqual(['https://a.espncdn.com/team/20.png'])
    expect(cache.get).toHaveBeenCalledWith(
      'https://a.espncdn.com/team/20.png',
      'team',
      'm',
      'later'
    )
    expect(deps.addresses).not.toHaveBeenCalled()
  })

  it('gives up on a read that has not answered in 5 s, fetching nothing and saying so once', async () => {
    const log = vi.fn()
    const { deps, cache, timers } = setup({ log })
    const hung = vi.fn(() => new Promise<{ id: string; url: string }[]>(() => undefined))
    const pending = createPictures(deps).logosAfterRefresh('nba', hung)
    expect(LOGO_READ_TIMEOUT_MS).toBe(5000)
    expect(timers).toHaveLength(1)
    timers.shift()?.()
    expect(await pending).toBe(0)
    expect(cache.asked).toEqual([])
    expect(log).toHaveBeenCalledTimes(1)
    expect(log.mock.calls[0][0]).toContain('could not be read after a refresh; skipped')
  })

  it('skips the logos when the read fails, and a slow read that answers in time is used', async () => {
    const log = vi.fn()
    const { deps, cache } = setup({ log })
    const p = createPictures(deps)
    expect(await p.logosAfterRefresh('nba', async () => Promise.reject(new Error('closed')))).toBe(
      0
    )
    expect(log).toHaveBeenCalledTimes(1)
    const slow = (): Promise<{ id: string; url: string }[]> =>
      new Promise((resolve) => setTimeout(() => resolve(teams()), 30))
    expect(await p.logosAfterRefresh('nba', slow)).toBe(2)
    expect(cache.asked).toHaveLength(2)
  })

  it('leaves the colleges’ logos to be fetched when first shown, reading nothing', async () => {
    const { deps, cache } = setup()
    const read = vi.fn(teams)
    expect(await createPictures(deps).logosAfterRefresh('ncaam', read)).toBe(0)
    expect(read).not.toHaveBeenCalled()
    expect(cache.asked).toEqual([])
  })

  it('queues nothing when pictures are off, or turned off while the addresses are read', async () => {
    const { deps, cache, settings } = setup()
    const p = createPictures(deps)
    const read = vi.fn(async () => {
      settings.set('pictures', 'off')
      return teams()
    })
    expect(await p.logosAfterRefresh('nba', read)).toBe(0)
    expect(cache.asked).toEqual([])
    const again = vi.fn(teams)
    expect(await p.logosAfterRefresh('nba', again)).toBe(0)
    expect(again).not.toHaveBeenCalled()
  })
})

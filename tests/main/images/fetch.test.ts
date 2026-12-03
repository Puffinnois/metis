import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  allowedAddress,
  createImageFetcher,
  IMAGE_HOST_ORIGIN,
  retryAfterMs
} from '@main/images/fetch'
import { userAgent } from '@main/images/userAgent'
import { PNG, startImageHost, type ImageHost } from './server'

let host: ImageHost
beforeAll(async () => {
  host = await startImageHost()
})
afterAll(() => host.close())

const fetcher = (): ReturnType<typeof createImageFetcher> =>
  createImageFetcher({ origin: host.origin, userAgent: userAgent('1.5.0'), timeoutMs: 5000 })

describe('the image host (D57)', () => {
  it('is ESPN’s, over HTTPS, and nothing else', () => {
    expect(IMAGE_HOST_ORIGIN).toBe('https://a.espncdn.com')
    expect(allowedAddress('https://a.espncdn.com/i/teamlogos/nba/500/okc.png')).toBe(true)
    expect(allowedAddress('https://a.espncdn.com/i/headshots/nba/players/full/1966.png')).toBe(true)
    expect(allowedAddress('http://a.espncdn.com/i/teamlogos/nba/500/okc.png')).toBe(false)
    expect(allowedAddress('https://stats.nba.com/media/logo.png')).toBe(false)
    expect(allowedAddress('https://a.espncdn.com.evil.example/x.png')).toBe(false)
    expect(allowedAddress('https://user@a.espncdn.com/x.png')).toBe(false)
    // Images only: no page, script or data from the host, nor its resizing service.
    expect(allowedAddress('https://a.espncdn.com/apis/site/v2/teams')).toBe(false)
    expect(
      allowedAddress('https://a.espncdn.com/combiner/i?img=/i/teamlogos/nba/500/okc.png')
    ).toBe(false)
    expect(allowedAddress('not a url')).toBe(false)
  })
})

describe('fetching a picture', () => {
  it('sends a plain client’s request: an honest user agent, no header dressed as a browser', async () => {
    const out = await fetcher()(`${host.origin}/ok/a.png`)
    expect(out).toEqual({
      kind: 'ok',
      bytes: PNG,
      type: 'image/png',
      etag: undefined,
      lastModified: undefined
    })
    expect(host.last.userAgent).toBe('Metis/1.5.0 (+https://github.com/Puffinnois/metis)')
    expect(host.last.accept).toBe('image/*')
    expect(host.last.other).toEqual([])
  })

  it('reads a 404 as no picture', async () => {
    expect(await fetcher()(`${host.origin}/missing/b.png`)).toEqual({
      kind: 'notFound',
      status: 404
    })
  })

  it('reads a 403 as a refusal with no wait given, and a 429’s Retry-After in seconds or as a date', async () => {
    expect(await fetcher()(`${host.origin}/refused/c.png`)).toEqual({
      kind: 'refused',
      status: 403,
      retryAfterMs: null
    })
    expect(await fetcher()(`${host.origin}/retry-after/7200/c.png`)).toEqual({
      kind: 'refused',
      status: 429,
      retryAfterMs: 7_200_000
    })
    const dated = await fetcher()(`${host.origin}/retry-after/date/c.png`)
    expect(dated.kind).toBe('refused')
    const ms = (dated as { retryAfterMs: number }).retryAfterMs
    expect(ms).toBeGreaterThan(3 * 60 * 60 * 1000 - 5000)
    expect(ms).toBeLessThanOrEqual(3 * 60 * 60 * 1000)
    expect(retryAfterMs('soon')).toBeNull()
    expect(retryAfterMs(null)).toBeNull()
  })

  it('reads a redirect as redirected, never followed', async () => {
    const before = host.hits.length
    expect(await fetcher()(`${host.origin}/redirect/d.png`)).toEqual({
      kind: 'redirected',
      status: 302
    })
    expect(host.hits.length).toBe(before + 1)
  })

  it('reads an answer that is not an image as broken', async () => {
    expect((await fetcher()(`${host.origin}/page/e.png`)).kind).toBe('broken')
  })

  it('stops reading a body past 2 MB when no length was given', async () => {
    expect(await fetcher()(`${host.origin}/big/e.png`)).toEqual({
      kind: 'broken',
      reason: 'over 2000000 bytes'
    })
  })

  it('refuses an image whose header names more than 4,096 px a side, before decoding it', async () => {
    expect(await fetcher()(`${host.origin}/huge/e.png`)).toEqual({
      kind: 'broken',
      reason: 'over 4,096 px a side'
    })
  })

  it('reads a server error or no answer as failed, never throwing', async () => {
    expect(await fetcher()(`${host.origin}/error/f.png`)).toEqual({
      kind: 'failed',
      reason: 'HTTP 500'
    })
    const offline = createImageFetcher({
      origin: 'http://127.0.0.1:9',
      userAgent: 'x',
      timeoutMs: 2000
    })
    expect((await offline('http://127.0.0.1:9/ok/g.png')).kind).toBe('failed')
  })

  it('sends nothing for an address off the host', async () => {
    const before = host.hits.length
    expect(await fetcher()('https://stats.nba.com/x.png')).toEqual({ kind: 'notAllowed' })
    expect(host.hits.length).toBe(before)
  })

  it('asks conditionally with the validators the host sent, and reads a 304 as unchanged', async () => {
    host.etag.version = 1
    const first = await fetcher()(`${host.origin}/etag/h.png`)
    expect(first).toMatchObject({
      kind: 'ok',
      etag: '"v1"',
      lastModified: 'Wed, 02 Dec 2026 10:00:00 GMT'
    })
    const again = await fetcher()(`${host.origin}/etag/h.png`, {
      etag: '"v1"',
      lastModified: 'Wed, 02 Dec 2026 10:00:00 GMT'
    })
    expect(again).toEqual({ kind: 'notModified', status: 304 })
    // The validators, and the no-cache lines a conditional fetch adds of itself; nothing a browser sends.
    expect(host.last.other).toEqual(expect.arrayContaining(['if-modified-since', 'if-none-match']))
    expect(
      host.last.other.filter(
        (h) => !['cache-control', 'pragma', 'if-modified-since', 'if-none-match'].includes(h)
      )
    ).toEqual([])
  })
})

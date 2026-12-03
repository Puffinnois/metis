import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { allowedAddress, createImageFetcher, IMAGE_HOST_ORIGIN } from '@main/images/fetch'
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
    // Images only: no page, script or data from the host.
    expect(allowedAddress('https://a.espncdn.com/apis/site/v2/teams')).toBe(false)
    expect(allowedAddress('not a url')).toBe(false)
  })
})

describe('fetching a picture', () => {
  it('sends a plain client’s request: an honest user agent, no header dressed as a browser', async () => {
    const out = await fetcher()(`${host.origin}/ok/a.png`)
    expect(out).toEqual({ kind: 'ok', bytes: PNG, type: 'image/png' })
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

  it('reads a 403 as a refusal, and a redirect as one too, never followed', async () => {
    expect(await fetcher()(`${host.origin}/refused/c.png`)).toEqual({
      kind: 'refused',
      status: 403
    })
    const before = host.hits.length
    expect(await fetcher()(`${host.origin}/redirect/d.png`)).toEqual({
      kind: 'refused',
      status: 302
    })
    expect(host.hits.length).toBe(before + 1)
  })

  it('reads an answer that is not an image as broken', async () => {
    expect((await fetcher()(`${host.origin}/page/e.png`)).kind).toBe('broken')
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

  it('asks nothing of an address off the host', async () => {
    const before = host.hits.length
    expect((await fetcher()('https://stats.nba.com/x.png')).kind).toBe('broken')
    expect(host.hits.length).toBe(before)
  })
})

import { tooLarge } from './dimensions'

/**
 * Fetching one picture from ESPN's image host (D57): a plain client, an honest user agent and no
 * header dressed as a browser (D7), images only. Anything that is not a picture comes back as an
 * outcome, never an exception: the caller records it and the screen draws its fallback.
 */

/** The one host Metis fetches pictures from (D57). */
export const IMAGE_HOST_ORIGIN = 'https://a.espncdn.com'

/** The validators the host sent with a picture, sent back to ask whether it changed. */
export interface Validators {
  etag?: string
  lastModified?: string
}

/** What a fetch came to. */
export type FetchOutcome =
  | ({ kind: 'ok'; bytes: Buffer; type: string } & Validators)
  /** 304 to a conditional request: the picture kept is still the host's. */
  | { kind: 'notModified'; status: number }
  /** 404 or 410: the host has no such picture. */
  | { kind: 'notFound'; status: number }
  /** The host said no (401, 403, 429); `retryAfterMs` from its `Retry-After`, when it sent one. */
  | { kind: 'refused'; status: number; retryAfterMs: number | null }
  /** A redirect, never followed: it could lead off the host. */
  | { kind: 'redirected'; status: number }
  /** An answer that is not an image, or too large to be one of these. */
  | { kind: 'broken'; reason: string }
  /** No request sent: the address is not one Metis fetches (another host, not an image path). */
  | { kind: 'notAllowed' }
  /** No answer: offline, a timeout, a server error. */
  | { kind: 'failed'; reason: string }

export interface FetcherOptions {
  /** The origin addresses must start with; tests pass their local server's. */
  origin?: string
  userAgent: string
  timeoutMs?: number
  /** A logo is under 150 KB and a headshot under 500 KB as published; past this it is not one. */
  maxBytes?: number
  fetchImpl?: typeof fetch
  now?: () => number
}

export const DEFAULT_TIMEOUT_MS = 15_000
export const DEFAULT_MAX_BYTES = 2_000_000

/** True for an address on the allowed origin over HTTPS (or the test origin), with nothing odd in it. */
export function allowedAddress(url: string, origin = IMAGE_HOST_ORIGIN): boolean {
  let u: URL
  let o: URL
  try {
    u = new URL(url)
    o = new URL(origin)
  } catch {
    return false
  }
  return (
    u.protocol === o.protocol &&
    u.host === o.host &&
    u.username === '' &&
    u.password === '' &&
    /\.(png|jpe?g|webp|gif)$/i.test(u.pathname)
  )
}

/** `Retry-After` as milliseconds from now: a number of seconds or an HTTP date; null otherwise. */
export function retryAfterMs(value: string | null, now = Date.now()): number | null {
  if (!value) return null
  const v = value.trim()
  if (/^\d+$/.test(v)) return Number(v) * 1000
  const at = Date.parse(v)
  return Number.isNaN(at) ? null : Math.max(0, at - now)
}

export type ImageFetcher = (url: string, validators?: Validators) => Promise<FetchOutcome>

/** Reads a body up to `max` bytes, stopping as soon as it passes: null when it does. */
async function readCapped(res: Response, max: number): Promise<Buffer | null> {
  if (!res.body) return Buffer.from(await res.arrayBuffer())
  const reader = res.body.getReader()
  const parts: Buffer[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) {
      await reader.cancel().catch(() => undefined)
      return null
    }
    parts.push(Buffer.from(value))
  }
  return Buffer.concat(parts)
}

export function createImageFetcher(options: FetcherOptions): ImageFetcher {
  const origin = options.origin ?? IMAGE_HOST_ORIGIN
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
  const doFetch = options.fetchImpl ?? fetch
  const now = options.now ?? Date.now
  return async (url, validators) => {
    if (!allowedAddress(url, origin)) return { kind: 'notAllowed' }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    const headers: Record<string, string> = { 'user-agent': options.userAgent, accept: 'image/*' }
    if (validators?.etag) headers['if-none-match'] = validators.etag
    if (validators?.lastModified) headers['if-modified-since'] = validators.lastModified
    try {
      const res = await doFetch(url, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers
      })
      if (res.status === 304) return { kind: 'notModified', status: 304 }
      if (res.status === 404 || res.status === 410) return { kind: 'notFound', status: res.status }
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        return {
          kind: 'refused',
          status: res.status,
          retryAfterMs: retryAfterMs(res.headers.get('retry-after'), now())
        }
      }
      if (res.status >= 300 && res.status < 400) return { kind: 'redirected', status: res.status }
      if (res.status !== 200) return { kind: 'failed', reason: `HTTP ${res.status}` }
      const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
      if (!type.startsWith('image/')) return { kind: 'broken', reason: `type ${type || 'none'}` }
      const declared = Number(res.headers.get('content-length') ?? 0)
      if (declared > maxBytes) return { kind: 'broken', reason: `${declared} bytes` }
      const bytes = await readCapped(res, maxBytes)
      if (!bytes) return { kind: 'broken', reason: `over ${maxBytes} bytes` }
      if (bytes.length === 0) return { kind: 'broken', reason: 'empty' }
      // Refused before anything decodes it: a header naming a huge image is not a logo or a face.
      if (tooLarge(bytes)) return { kind: 'broken', reason: 'over 4,096 px a side' }
      const etag = res.headers.get('etag') ?? undefined
      const lastModified = res.headers.get('last-modified') ?? undefined
      return { kind: 'ok', bytes, type, etag, lastModified }
    } catch (err) {
      return { kind: 'failed', reason: err instanceof Error ? err.message : String(err) }
    } finally {
      clearTimeout(timer)
    }
  }
}

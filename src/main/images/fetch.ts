/**
 * Fetching one picture from ESPN's image host (D57): a plain client, an honest user agent and no
 * header dressed as a browser (D7), images only. Anything that is not a picture comes back as an
 * outcome, never an exception: the caller records it and the screen draws its fallback.
 */

/** The one host Metis fetches pictures from (D57). */
export const IMAGE_HOST_ORIGIN = 'https://a.espncdn.com'

/** What a fetch came to. */
export type FetchOutcome =
  | { kind: 'ok'; bytes: Buffer; type: string }
  /** 404 or 410: the host has no such picture. */
  | { kind: 'notFound'; status: number }
  /** The host said no (401, 403, 429) or sent us elsewhere (a redirect, never followed). */
  | { kind: 'refused'; status: number }
  /** An answer that is not an image, or too large to be one of these. */
  | { kind: 'broken'; reason: string }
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

export type ImageFetcher = (url: string) => Promise<FetchOutcome>

export function createImageFetcher(options: FetcherOptions): ImageFetcher {
  const origin = options.origin ?? IMAGE_HOST_ORIGIN
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
  const doFetch = options.fetchImpl ?? fetch
  return async (url) => {
    if (!allowedAddress(url, origin)) return { kind: 'broken', reason: 'not an image address' }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await doFetch(url, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'user-agent': options.userAgent, accept: 'image/*' }
      })
      if (res.status === 404 || res.status === 410) return { kind: 'notFound', status: res.status }
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        return { kind: 'refused', status: res.status }
      }
      // A redirect is not followed: it could lead off the host, and nothing is worked around.
      if (res.status >= 300 && res.status < 400) return { kind: 'refused', status: res.status }
      if (res.status !== 200) return { kind: 'failed', reason: `HTTP ${res.status}` }
      const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
      if (!type.startsWith('image/')) return { kind: 'broken', reason: `type ${type || 'none'}` }
      const declared = Number(res.headers.get('content-length') ?? 0)
      if (declared > maxBytes) return { kind: 'broken', reason: `${declared} bytes` }
      const bytes = Buffer.from(await res.arrayBuffer())
      if (bytes.length === 0) return { kind: 'broken', reason: 'empty' }
      if (bytes.length > maxBytes) return { kind: 'broken', reason: `${bytes.length} bytes` }
      return { kind: 'ok', bytes, type }
    } catch (err) {
      return { kind: 'failed', reason: err instanceof Error ? err.message : String(err) }
    } finally {
      clearTimeout(timer)
    }
  }
}

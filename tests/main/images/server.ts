import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/**
 * A small local image host for the picture tests: no test touches the network. Each path answers as
 * one case the real host could: a picture, a 404, a refusal (with or without `Retry-After`), a
 * redirect, a page that is not an image, a file that claims to be a PNG and is not, a body too large,
 * an image too large, and a picture with validators that answers 304 when unchanged.
 */

/** A PNG's signature and header for a 64 × 64 image, and a few bytes: what the fake resizer accepts. */
export function png(width = 64, height = 64, fill = 7): Buffer {
  const ihdr = Buffer.alloc(25)
  ihdr.writeUInt32BE(13, 0)
  ihdr.write('IHDR', 4, 'latin1')
  ihdr.writeUInt32BE(width, 8)
  ihdr.writeUInt32BE(height, 12)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    ihdr,
    Buffer.alloc(200, fill)
  ])
}

export const PNG = png()

/**
 * A JPEG's start, an APP0 segment, then a baseline frame of the size given. `stray` puts a stray byte
 * between the two, which a decoder skips but the header reader cannot read past.
 */
export function jpeg(width: number, height: number, stray = false): Buffer {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, ...Buffer.alloc(14)])
  const sof = Buffer.alloc(19)
  sof.writeUInt8(0xff, 0)
  sof.writeUInt8(0xc0, 1)
  sof.writeUInt16BE(17, 2)
  sof.writeUInt8(8, 4)
  sof.writeUInt16BE(height, 5)
  sof.writeUInt16BE(width, 7)
  const gap = stray ? Buffer.from([0x00]) : Buffer.alloc(0)
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, gap, sof, Buffer.alloc(10)])
}

export interface ImageHost {
  origin: string
  /** Requests received, by path, in order. */
  hits: string[]
  /** The user agent and accept headers of the last request, and any other header it sent. */
  last: { userAgent: string | undefined; accept: string | undefined; other: string[] }
  /** The picture under `/etag/`: its version (the ETag and a byte of the body), and whether it fails. */
  etag: { version: number; failing: boolean }
  /** Each `/slow/` answer waits this long. */
  slowMs: number
  close(): Promise<void>
}

export async function startImageHost(): Promise<ImageHost> {
  const hits: string[] = []
  const last: ImageHost['last'] = { userAgent: undefined, accept: undefined, other: [] }
  const etag = { version: 1, failing: false }
  const host = { slowMs: 50 }
  const server: Server = createServer((req, res) => {
    const path = req.url ?? '/'
    hits.push(path)
    last.userAgent = req.headers['user-agent']
    last.accept = req.headers['accept']
    last.other = Object.keys(req.headers).filter(
      (h) =>
        ![
          'host',
          'user-agent',
          'accept',
          'connection',
          'accept-encoding',
          'accept-language',
          'sec-fetch-mode'
        ].includes(h)
    )
    if (path.startsWith('/ok/')) {
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': PNG.length })
      res.end(PNG)
    } else if (path.startsWith('/slow/')) {
      setTimeout(() => {
        res.writeHead(200, { 'content-type': 'image/png', 'content-length': PNG.length })
        res.end(PNG)
      }, host.slowMs)
    } else if (path.startsWith('/etag/')) {
      if (etag.failing) {
        res.writeHead(500)
        res.end()
        return
      }
      const tag = `"v${etag.version}"`
      if (req.headers['if-none-match'] === tag) {
        res.writeHead(304, { etag: tag })
        res.end()
        return
      }
      const body = png(64, 64, etag.version)
      res.writeHead(200, {
        'content-type': 'image/png',
        'content-length': body.length,
        etag: tag,
        'last-modified': 'Wed, 02 Dec 2026 10:00:00 GMT'
      })
      res.end(body)
    } else if (path.startsWith('/missing/')) {
      res.writeHead(404, { 'content-type': 'text/html' })
      res.end('<html>Not found</html>')
    } else if (path.startsWith('/refused/')) {
      res.writeHead(403, { 'content-type': 'text/html' })
      res.end('<html>Access denied</html>')
    } else if (path.startsWith('/retry-after/')) {
      // `/retry-after/<seconds or "date">/x.png`: a 429 with that wait.
      const wait = path.split('/')[2]
      const value = wait === 'date' ? new Date(Date.now() + 3 * 60 * 60 * 1000).toUTCString() : wait
      res.writeHead(429, { 'retry-after': value })
      res.end()
    } else if (path.startsWith('/redirect/')) {
      res.writeHead(302, { location: 'https://elsewhere.example/x.png' })
      res.end()
    } else if (path.startsWith('/page/')) {
      res.writeHead(200, { 'content-type': 'text/html' })
      res.end('<html>a page</html>')
    } else if (path.startsWith('/broken/')) {
      res.writeHead(200, { 'content-type': 'image/png' })
      res.end('this is not a png at all')
    } else if (path.startsWith('/big/')) {
      // 3 MB with no content-length: only reading it shows it is too large.
      res.writeHead(200, { 'content-type': 'image/png' })
      for (let i = 0; i < 30; i++) res.write(Buffer.alloc(100_000, 1))
      res.end()
    } else if (path.startsWith('/huge/')) {
      const body = png(5000, 5000)
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': body.length })
      res.end(body)
    } else if (path.startsWith('/error/')) {
      res.writeHead(500)
      res.end()
    } else {
      res.writeHead(404)
      res.end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    origin: `http://127.0.0.1:${port}`,
    hits,
    last,
    etag,
    get slowMs() {
      return host.slowMs
    },
    set slowMs(ms: number) {
      host.slowMs = ms
    },
    close: () => new Promise((resolve) => server.close(() => resolve()))
  }
}

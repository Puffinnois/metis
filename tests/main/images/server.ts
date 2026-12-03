import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/**
 * A small local image host for the picture tests: no test touches the network. Each path answers as
 * one case the real host could: a picture, a 404, a refusal, a redirect, a page that is not an
 * image, a file that claims to be a PNG and is not.
 */

/** The 8-byte PNG signature and a few bytes: enough for the fake resizer to accept as an image. */
export const PNG = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  Buffer.alloc(200, 7)
])

export interface ImageHost {
  origin: string
  /** Requests received, by path, in order. */
  hits: string[]
  /** The user agent and accept headers of the last request. */
  last: { userAgent: string | undefined; accept: string | undefined; other: string[] }
  close(): Promise<void>
}

export async function startImageHost(): Promise<ImageHost> {
  const hits: string[] = []
  const last: ImageHost['last'] = { userAgent: undefined, accept: undefined, other: [] }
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
    } else if (path.startsWith('/missing/')) {
      res.writeHead(404, { 'content-type': 'text/html' })
      res.end('<html>Not found</html>')
    } else if (path.startsWith('/refused/')) {
      res.writeHead(403, { 'content-type': 'text/html' })
      res.end('<html>Access denied</html>')
    } else if (path.startsWith('/redirect/')) {
      res.writeHead(302, { location: 'https://elsewhere.example/x.png' })
      res.end()
    } else if (path.startsWith('/page/')) {
      res.writeHead(200, { 'content-type': 'text/html' })
      res.end('<html>a page</html>')
    } else if (path.startsWith('/broken/')) {
      res.writeHead(200, { 'content-type': 'image/png' })
      res.end('this is not a png at all')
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
    close: () => new Promise((resolve) => server.close(() => resolve()))
  }
}

import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, isAbsolute, relative, resolve, sep } from 'node:path'

const mimeTypes = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json'],
  ['.xml', 'application/xml'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
  ['.avif', 'image/avif'],
  ['.gif', 'image/gif'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.ico', 'image/x-icon'],
  ['.woff2', 'font/woff2'],
  ['.pdf', 'application/pdf'],
  ['.mp4', 'video/mp4'],
  ['.webm', 'video/webm'],
  ['.vtt', 'text/vtt; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
])

interface StaticServerOptions {
  root: string
  basePath: string
}

function byteRange(header: string | undefined, size: number) {
  const match = header && /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return undefined

  const [, from = '', to = ''] = match
  if (size === 0 || (!from && !to)) return 'invalid'
  const requested = to ? Number(to) : size - 1
  const start = from ? Number(from) : Math.max(0, size - requested)
  const end = from ? Math.min(requested, size - 1) : size - 1
  if (start > end || !Number.isSafeInteger(start) || !Number.isSafeInteger(requested)) {
    return 'invalid'
  }

  return { start, end }
}

function insideRoot(root: string, file: string) {
  const path = relative(root, file)
  return path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path)
}

async function artifactPath(root: string, subpath: string) {
  const candidate = resolve(root, subpath)
  if (!insideRoot(root, candidate)) throw new Error('Invalid artifact path')
  const file = await realpath(candidate)
  if (!insideRoot(root, file)) throw new Error('Artifact path leaves site root')
  return file
}

function sendFile(
  request: IncomingMessage,
  response: ServerResponse,
  file: string,
  size: number,
  status = 200,
) {
  if (response.destroyed) return
  const range = status === 200 && request.method === 'GET'
    ? byteRange(request.headers.range, size)
    : undefined
  if (status === 200) response.setHeader('Accept-Ranges', 'bytes')
  if (range === 'invalid') {
    response.writeHead(416, { 'Content-Range': `bytes */${size}` }).end()
    return
  }

  response.statusCode = range ? 206 : status
  response.setHeader('Content-Type', mimeTypes.get(extname(file).toLowerCase()) ?? 'application/octet-stream')
  response.setHeader('Content-Length', range ? range.end - range.start + 1 : size)
  if (range) response.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`)

  if (request.method === 'HEAD') {
    response.end()
    return
  }

  const stream = createReadStream(file, range)
  response.once('close', () => stream.destroy())
  stream.on('error', () => response.destroy()).pipe(response)
}

async function notFound(request: IncomingMessage, response: ServerResponse, root: string) {
  if (response.destroyed) return
  try {
    const file = await artifactPath(root, '404.html')
    const info = await stat(file)
    if (info.isFile()) {
      sendFile(request, response, file, info.size, 404)
      return
    }
  } catch {
    // Serve a short HTTP response when the artifact has no standalone 404.
  }

  const body = 'Not found'
  response.writeHead(404, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  }).end(request.method === 'HEAD' ? undefined : body)
}

export function createStaticServer({ root, basePath }: StaticServerOptions) {
  if (!/^\/(?:[A-Za-z0-9._~-]+\/)*$/.test(basePath)) throw new Error('Expected an absolute static site base with a trailing slash')
  const output = resolve(root)

  return createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end()
      return
    }

    let artifactRoot = output
    try {
      artifactRoot = await realpath(output)
      const target = request.url ?? '/'
      if (!target.startsWith('/') || target.startsWith('//')) throw new Error('Unexpected request target')
      const url = new URL(target, 'http://127.0.0.1')
      const baseWithoutSlash = basePath.slice(0, -1)
      if (url.pathname !== baseWithoutSlash && !url.pathname.startsWith(basePath)) {
        throw new Error('Unexpected base path')
      }

      const path = decodeURIComponent(url.pathname.slice(basePath.length))
      if (path.includes('\\') || path.includes('\0')) throw new Error('Invalid path')
      let file = await artifactPath(artifactRoot, path)
      let info = await stat(file)
      if (info.isDirectory()) {
        file = await artifactPath(artifactRoot, resolve(file, 'index.html'))
        info = await stat(file)
        if (info.isFile() && !url.pathname.endsWith('/')) {
          response.writeHead(308, { Location: url.pathname + '/' + url.search }).end()
          return
        }
      }

      if (!info.isFile()) throw new Error('Expected file')
      sendFile(request, response, file, info.size)
    } catch {
      await notFound(request, response, artifactRoot)
    }
  })
}

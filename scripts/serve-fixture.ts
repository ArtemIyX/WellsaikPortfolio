import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, resolve, sep } from 'node:path'

const root = resolve('node_modules/.cache/portfolio-engine/fixture')
const base = '/portfolio-engine/'
const mimeTypes = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json'],
  ['.xml', 'application/xml'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.ico', 'image/x-icon'],
  ['.woff2', 'font/woff2'],
  ['.pdf', 'application/pdf'],
  ['.mp4', 'video/mp4'],
  ['.webm', 'video/webm'],
  ['.vtt', 'text/vtt; charset=utf-8'],
])

createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }

  try {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1')
    if (!url.pathname.startsWith(base)) throw new Error('Unexpected base path')

    const relative = decodeURIComponent(url.pathname.slice(base.length))
    if (relative.includes('\\') || relative.includes('\0')) throw new Error('Invalid path')

    let file = resolve(root, relative)
    if (file !== root && !file.startsWith(root + sep)) throw new Error('Invalid path')

    if ((await stat(file)).isDirectory()) {
      if (!url.pathname.endsWith('/')) {
        response.writeHead(308, { Location: url.pathname + '/' + url.search }).end()
        return
      }
      file = resolve(file, 'index.html')
    }

    const info = await stat(file)
    if (!info.isFile()) throw new Error('Expected file')

    response.setHeader('Content-Type', mimeTypes.get(extname(file)) ?? 'application/octet-stream')
    response.setHeader('Content-Length', info.size)
    if (request.method === 'HEAD') {
      response.end()
    } else {
      createReadStream(file)
        .on('error', () => response.destroy())
        .pipe(response)
    }
  } catch {
    const notFound = resolve(root, '404.html')
    const info = await stat(notFound).catch(() => undefined)
    if (info?.isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' })
      if (request.method === 'HEAD') response.end()
      else createReadStream(notFound).on('error', () => response.destroy()).pipe(response)
      return
    }

    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found')
  }
}).listen(4179, '127.0.0.1')

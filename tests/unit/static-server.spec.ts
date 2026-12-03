// @vitest-environment node
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createStaticServer } from '../../scripts/static/server'

const temporaryParent = tmpdir()
let root: string

beforeAll(async () => {
  root = await mkdtemp(join(temporaryParent, 'portfolio-static-http-'))
  await mkdir(join(root, 'projects', 'sample'), { recursive: true })
  await mkdir(join(root, 'media'))
  await writeFile(join(root, 'index.html'), '<h1>Overview</h1>')
  await writeFile(join(root, 'projects', 'sample', 'index.html'), '<h1>Sample project</h1>')
  await writeFile(join(root, '404.html'), '<h1>Page not found</h1>')
  await writeFile(join(root, 'media', 'cv.pdf'), '%PDF-sample')
})

afterAll(async () => {
  if (root && dirname(root) === temporaryParent) await rm(root, { force: true, recursive: true })
})

async function withServer(basePath: string, exercise: (origin: string) => Promise<void>) {
  const server = createStaticServer({ root, basePath })
  expect(server.listening).toBe(false)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    await exercise('http://127.0.0.1:' + (server.address() as AddressInfo).port)
  } finally {
    await new Promise<void>((complete, fail) => {
      server.close((error) => error ? fail(error) : complete())
      server.closeAllConnections()
    })
  }
}

it('redirects the nested mount itself and preserves its query', async () => {
  const basePath = '/sites/portfolio/'
  await withServer(basePath, async (origin) => {
    const response = await fetch(origin + basePath.slice(0, -1) + '?q=C%2B%2B', { redirect: 'manual' })
    expect(response.status).toBe(308)
    expect(response.headers.get('location')).toBe(basePath + '?q=C%2B%2B')
  })
})

describe.each(['/', '/sites/portfolio/'])('static HTTP under %s', (basePath) => {
  it('serves real directory HTML and redirects slash variants with their query', async () => {
    await withServer(basePath, async (origin) => {
      const entry = await fetch(origin + basePath)
      expect(entry.status).toBe(200)
      expect(await entry.text()).toContain('Overview')

      const folder = basePath + 'projects/sample'
      const redirect = await fetch(origin + folder + '?q=C%2B%2B', { redirect: 'manual' })
      expect(redirect.status).toBe(308)
      expect(redirect.headers.get('location')).toBe(folder + '/?q=C%2B%2B')
      const detail = await fetch(origin + folder + '/')
      expect(detail.status).toBe(200)
      expect(detail.headers.get('content-type')).toBe('text/html; charset=utf-8')
      expect(await detail.text()).toBe('<h1>Sample project</h1>')
    })
  })

  it('returns an actual 404 for absent routes and expected method responses', async () => {
    await withServer(basePath, async (origin) => {
      for (const path of [basePath + 'projects/unknown/', basePath + 'media/missing.pdf', '/outside/']) {
        const response = await fetch(origin + path)
        expect(response.status).toBe(404)
        expect(await response.text()).toBe('<h1>Page not found</h1>')
      }

      const head = await fetch(origin + basePath + 'absent/', { method: 'HEAD' })
      expect(head.status).toBe(404)
      expect(head.headers.get('content-type')).toBe('text/html; charset=utf-8')
      expect(await head.text()).toBe('')
      const post = await fetch(origin + basePath, { method: 'POST' })
      expect(post.status).toBe(405)
      expect(post.headers.get('allow')).toBe('GET, HEAD')
    })
  })

  it('serves full, partial and HEAD media responses with accurate byte counts', async () => {
    await withServer(basePath, async (origin) => {
      const url = origin + basePath + 'media/cv.pdf'
      const full = await fetch(url)
      expect(full.status).toBe(200)
      expect(full.headers.get('content-type')).toBe('application/pdf')
      expect(full.headers.get('content-length')).toBe('11')
      expect(full.headers.get('accept-ranges')).toBe('bytes')
      expect(await full.text()).toBe('%PDF-sample')

      for (const [range, contentRange, bytes] of [
        ['bytes=0-4', 'bytes 0-4/11', '%PDF-'],
        ['bytes=8-', 'bytes 8-10/11', 'ple'],
        ['bytes=-3', 'bytes 8-10/11', 'ple'],
      ] as const) {
        const partial = await fetch(url, { headers: { Range: range } })
        expect(partial.status).toBe(206)
        expect(partial.headers.get('content-range')).toBe(contentRange)
        expect(await partial.text()).toBe(bytes)
      }

      const head = await fetch(url, { method: 'HEAD', headers: { Range: 'bytes=0-4' } })
      expect(head.status).toBe(200)
      expect(head.headers.get('content-length')).toBe('11')
      expect(head.headers.get('content-range')).toBeNull()
      expect(await head.text()).toBe('')

      const invalid = await fetch(url, { headers: { Range: 'bytes=500-' } })
      expect(invalid.status).toBe(416)
      expect(invalid.headers.get('content-range')).toBe('bytes */11')
    })
  })
})

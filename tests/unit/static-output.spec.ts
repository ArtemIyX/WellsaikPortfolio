// @vitest-environment node
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RouteMetadata } from '../../src/domain/content/catalog-types'
import { isProductionOrigin } from '../../scripts/content/site-origin'
import { routeHeadAttribute } from '../../src/domain/content/route-head'
import { auditStaticArtifact } from '../../scripts/static/audit'
import { bundleReceiptPath, sha256 } from '../../scripts/static/bundle-receipt'
import {
  parseStaticConfig,
  readStaticConfig,
  readStaticPublication,
  readStaticReceipt,
  staticBuildPaths,
} from '../../scripts/static/config'
import { emitStaticSite } from '../../scripts/static/emit'
import { renderSitemap } from '../../scripts/static/html'

vi.mock(import('node:fs/promises'), async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, rename: vi.fn<typeof actual.rename>(actual.rename) }
})

async function failRename(target: string, message: string) {
  const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')
  vi.mocked(rename).mockImplementation(async (from, to) => {
    if (to === target) throw Object.assign(new Error(message), { code: 'EIO' })
    await actual.rename(from, to)
  })
}

const origin = 'https://fixture.example.com'
const fixtureContents = 'Vite artifact fixture'
const testContentDigest = '1'.repeat(64)
const title = 'Owner\'s <notes> & "quotes"'
const biography = 'A <script> example can be shown as text.'
const studioName = 'Studio & crew'
const shareImage = 'projects/source/share.png'

function sources(basePath: string, withProject = true) {
  const catalog = {
    site: {
      schemaVersion: 1,
      siteName: 'Static fixture',
      publicOrigin: origin,
      basePath,
      defaultDescription: 'Approved fixture default.',
    },
    profile: { name: title },
    projects: withProject ? [{ id: 'hero', title }] : [],
    studios: [{ id: 'studio', name: studioName }],
  }
  const routePaths = [
    '/',
    '/career/',
    '/links/',
    '/contacts/',
    '/projects/',
    '/career/studios/studio/',
  ]
  if (withProject) routePaths.push('/projects/hero/')
  const routes: RouteMetadata[] = routePaths.reverse().map((route) => ({
    path: route,
    title: route === '/projects/hero/' ? title : 'Fixture ' + route,
    description: route === '/' ? biography : 'Approved metadata for ' + route,
    canonical: origin + basePath + route.slice(1),
    ...(route === '/projects/hero/'
      ? {
          imageUrl: origin + basePath + 'media/' + shareImage,
          imageAlt: title,
        }
      : {}),
  }))
  const assets = [
    {
      id: shareImage,
      path: 'media/' + shareImage,
      kind: 'image',
      mime: 'image/png',
      bytes: 42,
      width: 100,
      height: 100,
    },
  ]
  return { catalog, routes, assets, contentDigest: testContentDigest }
}

function template(base: string, profile = 'fixture') {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="color-scheme" content="dark">
<link rel="icon" href="${base}assets/favicon-prebuilt.svg">
<!-- portfolio-head:start -->
<title>Portfolio</title>
<meta name="portfolio-build-profile" content="${profile}">
<!-- portfolio-head:end -->
<script type="module" crossorigin src="${base}assets/entry-prebuilt.js"></script>
<link rel="stylesheet" crossorigin href="${base}assets/index-prebuilt.css">
<link rel="modulepreload" href="${base}assets/preload-prebuilt.js">
</head>
<body>
<div id="app"></div>
<!-- portfolio-fallback:start -->
<!-- portfolio-fallback:end -->
</body>
</html>
`
}

describe('static output', () => {
  let checkout: string
  let paths: ReturnType<typeof staticBuildPaths>

  beforeEach(async () => {
    checkout = await mkdtemp(path.join(os.tmpdir(), 'portfolio-static-'))
    paths = staticBuildPaths(checkout, 'fixture')
  })

  afterEach(async () => {
    vi.mocked(rename).mockReset()
    await rm(checkout, { recursive: true, force: true })
  })

  async function recordBundle(basePath: string, contentDigest = testContentDigest) {
    await writeFile(bundleReceiptPath(checkout, 'fixture'), JSON.stringify({
      schemaVersion: 2,
      profile: 'fixture',
      basePath,
      contentDigest,
      files: [{
        path: 'assets/entry-prebuilt.js',
        bytes: Buffer.byteLength(fixtureContents),
        digest: sha256(fixtureContents),
      }],
    }))
  }

  async function seed(base: string, profile = 'fixture') {
    await mkdir(path.join(paths.output, 'assets'), { recursive: true })
    await writeFile(path.join(paths.output, 'index.html'), template(base, profile))
    await Promise.all(
      [
        'favicon-prebuilt.svg',
        'entry-prebuilt.js',
        'index-prebuilt.css',
        'preload-prebuilt.js',
      ].map((filename) =>
        writeFile(path.join(paths.output, 'assets', filename), fixtureContents),
      ),
    )
    await recordBundle(base)
  }

  function read(relative: string) {
    return readFile(path.join(paths.output, relative), 'utf8')
  }

  it.each(['/', '/portfolio-engine/'])(
    'creates deterministic directory HTML, optional images, sitemap and standalone 404 under %s',
    async (base) => {
      await seed(base)
      const input = sources(base)
      const config = parseStaticConfig({ checkout, profile: 'fixture', ...input })
      const summary = await emitStaticSite(config)
      expect(await readStaticReceipt(paths)).toEqual(summary)
      expect(path.relative(paths.output, paths.receipt).startsWith('..')).toBe(true)
      expect(summary.routeFiles).toEqual([
        'index.html',
        'career/index.html',
        'career/studios/studio/index.html',
        'contacts/index.html',
        'links/index.html',
        'projects/index.html',
        'projects/hero/index.html',
      ])

      const root = await read('index.html')
      const project = await read('projects/hero/index.html')
      const studio = await read('career/studios/studio/index.html')
      const sitemap = await read('sitemap.xml')
      const notFound = await read('404.html')
      const escapedTitle = 'Owner&#39;s &lt;notes&gt; &amp; &quot;quotes&quot;'

      expect(project).toContain(`<title>${escapedTitle}</title>`)
      expect(project).toContain(
        `<meta ${routeHeadAttribute} property="og:title" content="${escapedTitle}">`,
      )
      expect(project).toContain(
        `<meta ${routeHeadAttribute} property="og:image:alt" content="${escapedTitle}">`,
      )
      expect(project).toContain(`href="${origin + base}projects/hero/"`)
      expect(project).toContain(`content="${origin + base}media/${shareImage}"`)
      expect(project).toContain('name="twitter:card" content="summary_large_image"')
      expect(project).toContain('<noscript>')
      expect(project).toContain(`<h1>${escapedTitle}</h1>`)
      expect(root).toContain(`<h1>${escapedTitle}</h1>`)
      expect(root).toContain('A &lt;script&gt; example can be shown as text.')
      expect(root).not.toContain('property="og:image"')
      expect(root).toContain('name="twitter:card" content="summary"')
      expect(studio).toContain('<h1>Studio &amp; crew</h1>')

      for (const relative of summary.routeFiles) {
        const html = await read(relative)
        expect(html).toContain(
          `<script type="module" crossorigin src="${base}assets/entry-prebuilt.js"></script>`,
        )
        expect(html).toContain(
          `<link rel="stylesheet" crossorigin href="${base}assets/index-prebuilt.css">`,
        )
        expect(html).toContain(
          `<link rel="modulepreload" href="${base}assets/preload-prebuilt.js">`,
        )
        expect(html).not.toContain('portfolio-build-profile')
        expect(html.match(/<title>/gu)).toHaveLength(1)
        expect(html.match(/rel="canonical"/gu)).toHaveLength(1)
      }

      expect(sitemap.match(/<loc>/gu)).toHaveLength(summary.routeFiles.length)
      expect(sitemap).toContain(`<loc>${origin + base}projects/hero/</loc>`)
      expect(sitemap).not.toContain('404.html')
      expect(notFound).not.toContain('<script')
      expect(notFound).not.toContain('canonical')
      expect(notFound).toContain('name="robots" content="noindex"')
      expect(notFound).toContain('<h1>Page not found</h1>')
      expect(notFound).toContain(`<a href="${base}">Overview</a>`)
      expect(notFound).toContain(`<a href="${base}projects/">Projects</a>`)

      expect(await emitStaticSite(config)).toEqual(summary)
      expect(await read('index.html')).toBe(root)
      expect(await read('projects/hero/index.html')).toBe(project)
      expect(await read('sitemap.xml')).toBe(sitemap)
    },
  )

  it('reads generated manifests and removes only previously emitted stale route files', async () => {
    const base = '/portfolio-engine/'
    await seed(base)
    const input = sources(base)
    await mkdir(paths.generated, { recursive: true })
    const writeSources = (values: ReturnType<typeof sources>) =>
      Promise.all([
        writeFile(path.join(paths.generated, 'catalog.json'), JSON.stringify(values.catalog)),
        writeFile(path.join(paths.generated, 'route-manifest.json'), JSON.stringify(values.routes)),
        writeFile(path.join(paths.generated, 'asset-manifest.json'), JSON.stringify(values.assets)),
      ])
    await writeSources(input)
    const previous = await readStaticConfig(checkout, 'fixture')
    await recordBundle(base, previous.contentDigest)
    const receipt = await emitStaticSite(previous)
    const unowned = path.join(paths.output, 'projects', 'kept.txt')
    await cp(path.join(paths.output, 'assets', 'entry-prebuilt.js'), unowned)
    const existingRoot = await read('index.html')
    const existingPage = await read('projects/hero/index.html')
    const existingSitemap = await read('sitemap.xml')

    await writeSources(sources(base, false))
    const next = await readStaticConfig(checkout, 'fixture')
    expect(next.contentDigest).not.toBe(previous.contentDigest)
    await expect(emitStaticSite(next)).rejects.toThrow('different generated content')
    await expect(auditStaticArtifact(next)).rejects.toThrow('different generated content')
    expect(await read('index.html')).toBe(existingRoot)
    expect(await read('projects/hero/index.html')).toBe(existingPage)
    expect(await read('sitemap.xml')).toBe(existingSitemap)
    expect(await readStaticReceipt(paths)).toEqual(receipt)
    expect(await readStaticPublication(paths)).toBeUndefined()

    await recordBundle(base, next.contentDigest)
    await writeFile(path.join(paths.output, 'index.html'), template(base))
    const result = await emitStaticSite(next)
    expect(result.contentDigest).toBe(next.contentDigest)
    expect(result.routeFiles).not.toContain('projects/hero/index.html')
    await expect(read('projects/hero/index.html')).rejects.toThrow('ENOENT')
    expect(await read('projects/kept.txt')).toBe(fixtureContents)
    expect(await read('sitemap.xml')).not.toContain('projects/hero/')
  })

  it('requires a rebuild for a bundle receipt without a content digest', async () => {
    const base = '/portfolio-engine/'
    await seed(base)
    const file = bundleReceiptPath(checkout, 'fixture')
    const { contentDigest: _contentDigest, ...oldBundle } = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>
    await writeFile(file, JSON.stringify({ ...oldBundle, schemaVersion: 1 }))
    const config = parseStaticConfig({ checkout, profile: 'fixture', ...sources(base) })

    await expect(emitStaticSite(config)).rejects.toThrow('Rebuild with npm run build:fixture')
    expect(await read('index.html')).toBe(template(base))
    await expect(read('404.html')).rejects.toThrow('ENOENT')
  })

  it('requires a fresh Vite shell to migrate an older static receipt', async () => {
    const base = '/portfolio-engine/'
    await seed(base)
    const config = parseStaticConfig({ checkout, profile: 'fixture', ...sources(base) })
    const { contentDigest, ...receipt } = await emitStaticSite(config)
    await writeFile(paths.receipt, JSON.stringify({ ...receipt, schemaVersion: 1 }))

    await expect(emitStaticSite(config)).rejects.toThrow('Rebuild the Vite shell')
    await expect(auditStaticArtifact(config)).rejects.toThrow('inconsistent fixture static artifact provenance')

    await writeFile(path.join(paths.output, 'index.html'), template(base))
    await expect(emitStaticSite(config)).resolves.toEqual({ ...receipt, contentDigest, schemaVersion: 2 })
  })

  it.each(['first emit', 'update'] as const)('recovers after receipt publication fails on %s', async (scenario) => {
    const base = '/portfolio-engine/'
    await seed(base)
    const update = scenario === 'update'
    const original = update
      ? await emitStaticSite(parseStaticConfig({ checkout, profile: 'fixture', ...sources(base) }))
      : undefined
    const input = sources(base, !update)
    const config = parseStaticConfig({
      checkout,
      profile: 'fixture',
      ...input,
      routes: input.routes.map((route) =>
        route.path === '/' ? { ...route, title: 'Recovered overview' } : route,
      ),
    })
    await failRename(paths.receipt, 'Receipt write interrupted')

    await expect(emitStaticSite(config)).rejects.toThrow('Receipt write interrupted')
    expect(await read('index.html')).toContain('<title>Recovered overview</title>')
    expect(await readStaticReceipt(paths)).toEqual(original)
    const pending = await readStaticPublication(paths)
    expect(pending?.prepared).toBe(true)
    expect(pending?.receipt.rootDigest).not.toBe(original?.rootDigest)

    vi.mocked(rename).mockReset()
    expect(await emitStaticSite(config)).toEqual(pending?.receipt)
    expect(await readStaticReceipt(paths)).toEqual(pending?.receipt)
    expect(await readStaticPublication(paths)).toBeUndefined()
    expect(await readdir(path.join(paths.output, 'projects', 'hero'))).toEqual(update ? [] : ['index.html'])
    expect((await read('sitemap.xml')).includes('projects/hero/')).toBe(!update)
  })

  it('cleans routes written before an interruption when the manifest changes', async () => {
    const base = '/portfolio-engine/'
    await seed(base)
    const input = sources(base)
    const route = '/projects/z-last/'
    input.catalog.projects.push({ id: 'z-last', title: 'Last project' })
    input.routes.push({
      path: route,
      title: 'Last project',
      description: 'A project written late in emission.',
      canonical: origin + base + route.slice(1),
    })
    const untouched = path.join(paths.output, route.slice(1), 'index.html')
    await mkdir(path.dirname(untouched), { recursive: true })
    await writeFile(untouched, 'Independent file')
    const config = parseStaticConfig({ checkout, profile: 'fixture', ...input })
    await failRename(untouched, 'Route write interrupted')

    await expect(emitStaticSite(config)).rejects.toThrow('Route write interrupted')
    const stagingDirectories = vi.mocked(rename).mock.calls.map(([from]) => path.dirname(String(from)))
    expect(new Set(stagingDirectories)).toEqual(new Set([path.dirname(paths.receipt)]))
    expect(await readStaticReceipt(paths)).toBeUndefined()
    expect((await readStaticPublication(paths))?.prepared).toBe(false)
    expect(await read('index.html')).toBe(template(base))
    expect(await read('projects/hero/index.html')).toContain('<title>')

    vi.mocked(rename).mockReset()
    const result = await emitStaticSite(parseStaticConfig({ checkout, profile: 'fixture', ...sources(base, false) }))
    expect(result.routeFiles).not.toContain('projects/hero/index.html')
    await expect(read('projects/hero/index.html')).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await readFile(untouched, 'utf8')).toBe('Independent file')
    expect(await readStaticPublication(paths)).toBeUndefined()
  })

  it('rejects generated routes with hostile paths, wrong canonicals, duplicates or unapproved share assets', () => {
    const input = sources('/')
    const route = input.routes[0]
    if (!route) throw new Error('Expected a route fixture')
    const config = { checkout, profile: 'fixture' as const, ...input }
    expect(() =>
      parseStaticConfig({
        ...config,
        routes: [{ ...route, path: '/projects/../hidden/' }, ...input.routes.slice(1)],
      }),
    ).toThrow('Invalid static route path')
    expect(() =>
      parseStaticConfig({
        ...config,
        routes: [{ ...route, canonical: route.canonical + '?q=private' }, ...input.routes.slice(1)],
      }),
    ).toThrow('Canonical URL must match')
    expect(() => parseStaticConfig({ ...config, routes: [...input.routes, route] })).toThrow(
      'Duplicate or unexpected static route',
    )
    expect(() =>
      parseStaticConfig({
        ...config,
        routes: [{ ...route, imageUrl: origin + '/not-approved.png' }, ...input.routes.slice(1)],
      }),
    ).toThrow('Static route share image must reference an approved image')
    expect(() => parseStaticConfig({ ...config, profile: 'production' })).toThrow(
      'requires the actual HTTPS site origin',
    )
  })

  it.each([
    'https://portfolio.example',
    'https://portfolio.test',
    'https://portfolio.localhost',
    'https://127.0.0.1',
    'https://100.64.0.1',
    'https://192.168.3.8',
    'https://203.0.113.3',
    'https://[::1]',
    'https://[fd00::1]',
  ])('reserves %s for local or fixture use', (value) => {
    expect(isProductionOrigin(value)).toBe(false)
    expect(isProductionOrigin('https://portfolio.custom-site.dev')).toBe(true)
  })

  it('fails mismatched or unproven shell input before writing public files', async () => {
    const base = '/portfolio-engine/'
    await seed(base, 'production')
    const config = parseStaticConfig({ checkout, profile: 'fixture', ...sources(base) })
    await expect(emitStaticSite(config)).rejects.toThrow('build profile or provenance')
    await expect(read('404.html')).rejects.toThrow('ENOENT')
    expect(await read('index.html')).toBe(template(base, 'production'))

    await writeFile(path.join(paths.output, 'index.html'), template('/'))
    await expect(emitStaticSite(config)).rejects.toThrow('configured base')
    await expect(read('404.html')).rejects.toThrow('ENOENT')
  })

  it('rejects route-directory links without writing through them', async () => {
    const base = '/portfolio-engine/'
    await seed(base)
    const other = path.join(checkout, 'elsewhere')
    await mkdir(other)
    await symlink(
      other,
      path.join(paths.output, 'projects'),
      process.platform === 'win32' ? 'junction' : 'dir',
    )
    const config = parseStaticConfig({ checkout, profile: 'fixture', ...sources(base) })
    await expect(emitStaticSite(config)).rejects.toThrow('Symbolic links are unsupported')
    expect(await read('index.html')).toBe(template(base))
    await expect(readFile(path.join(other, 'index.html'), 'utf8')).rejects.toThrow('ENOENT')
  })

  it('escapes XML text independently from route validation', () => {
    expect(
      renderSitemap([
        {
          path: '/',
          title: title,
          description: title,
          canonical: 'https://example.test/one?a=&b=<',
        },
      ]),
    ).toContain('<loc>https://example.test/one?a=&amp;b=&lt;</loc>')
  })
})

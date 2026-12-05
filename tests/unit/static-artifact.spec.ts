// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { auditStaticArtifact } from '../../scripts/static/audit'
import { scriptResources } from '../../scripts/static/audit-resources'
import { bundleReceiptPath, sha256 } from '../../scripts/static/bundle-receipt'
import { parseStaticConfig, type ContentProfile } from '../../scripts/static/config'
import { emitStaticSite } from '../../scripts/static/emit'
import { workspaces } from '../../src/router/routes'

const media = 'media/profile/resume.pdf'
const authorCopy = 'A build fixture is documented in this portfolio.'
const description = 'Approved details & an inline <code> example.'
const hero = '/projects/hero/'

describe('static artifact audit', () => {
  let checkout: string

  beforeEach(async () => {
    checkout = await mkdtemp(path.join(os.tmpdir(), 'portfolio-audit-'))
  })

  afterEach(async () => {
    await rm(checkout, { recursive: true, force: true })
  })

  async function save(root: string, file: string, value: string) {
    const target = path.join(root, file)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, value)
  }

  async function seed(options: {
    base?: string
    profile?: ContentProfile
    script?: string
    css?: string
  } = {}) {
    const { base = '/portfolio-engine/', profile = 'fixture' } = options
    const origin = profile === 'fixture' ? 'https://fixture.example.com' : 'https://portfolio.custom-site.dev'
    const pdf = '%PDF-1.4\nApproved public document\n'
    const config = parseStaticConfig({
      checkout,
      profile,
      contentDigest: 'a'.repeat(64),
      catalog: {
        site: {
          schemaVersion: 1,
          siteName: 'Static audit test',
          publicOrigin: origin,
          basePath: base,
          defaultDescription: authorCopy,
        },
        profile: { name: 'Owner & contributor' },
        projects: [{ id: 'hero', title: 'Project details' }],
        studios: [],
      },
      routes: [...workspaces.map(({ path }) => path), hero].map((route) => ({
        path: route,
        title: 'Portfolio ' + route,
        description: route === '/' ? authorCopy : description,
        canonical: origin + base + route.slice(1),
      })),
      assets: [
        { id: 'profile/resume.pdf', path: media, kind: 'pdf', mime: 'application/pdf', bytes: Buffer.byteLength(pdf) },
      ],
    })
    const { output, publicDirectory } = config.paths
    const asset = base + 'assets/'
    const bundleFiles = {
      'assets/entry.js': options.script ??
        'export const outbound = "https://example.com/approved"; new Worker(new URL("./worker.js", import.meta.url));',
      'assets/style.css': options.css ?? '.logo { background-image: url("data:image/svg+xml,%3Csvg%3E"); }',
      'assets/worker.js': 'export {};',
    }

    for (const [file, contents] of Object.entries(bundleFiles)) await save(output, file, contents)
    await save(output, 'index.html', [
      '<!doctype html><html lang="en"><head>',
      '<!-- portfolio-head:start --><title>Portfolio</title>',
      '<meta name="portfolio-build-profile" content="' + profile + '"><!-- portfolio-head:end -->',
      '<script type="module" src="' + asset + 'entry.js"></script>',
      '<link rel="stylesheet" href="' + asset + 'style.css">',
      '</head><body><div id="app"></div>',
      '<!-- portfolio-fallback:start --><!-- portfolio-fallback:end -->',
      '</body></html>',
    ].join('\n'))
    await save(output, media, pdf)
    await save(publicDirectory, media, pdf)
    if (profile === 'production') {
      for (const name of ['licenses/dependency.txt', 'fonts/LICENSES.txt']) {
        await save(output, name, 'Test license notice')
        await save(publicDirectory, name, 'Test license notice')
      }
    }

    const bundleReceipt = bundleReceiptPath(checkout, profile)
    await save(path.dirname(bundleReceipt), path.basename(bundleReceipt), JSON.stringify({
      schemaVersion: 2,
      profile,
      basePath: base,
      contentDigest: config.contentDigest,
      files: Object.entries(bundleFiles).map(([file, contents]) => ({
        path: file, bytes: Buffer.byteLength(contents), digest: sha256(contents),
      })),
    }))
    await emitStaticSite(config)
    return config
  }

  it.each(['/', '/portfolio-engine/'])('accepts safe route, runtime, and media files for %s', async (base) => {
    const config = await seed({ base })
    await expect(auditStaticArtifact(config)).resolves.toEqual({
      profile: 'fixture', routes: 6, assets: 1, files: 12, reviewRequired: [],
    })
  })

  it('accepts notices and ordinary prose containing the word fixture in a production audit', async () => {
    const config = await seed({ profile: 'production' })
    await expect(auditStaticArtifact(config)).resolves.toEqual({
      profile: 'production', routes: 6, assets: 1, files: 14, reviewRequired: [],
    })
  })

  it('rejects fixture provenance even when the expected routes use an admissible origin', async () => {
    const config = await seed({ profile: 'production' })
    const receipt = JSON.parse(await readFile(config.paths.receipt, 'utf8')) as Record<string, unknown>
    receipt.profile = 'fixture'
    await writeFile(config.paths.receipt, JSON.stringify(receipt))
    await expect(auditStaticArtifact(config)).rejects.toThrow('inconsistent production static artifact provenance')
  })

  it('rejects static pages emitted from a different snapshot than the bundle', async () => {
    const config = await seed()
    const changed = { ...config, contentDigest: 'b'.repeat(64) }
    const filename = bundleReceiptPath(config.paths.checkout, config.profile)
    const bundle = JSON.parse(await readFile(filename, 'utf8')) as Record<string, unknown>
    await writeFile(filename, JSON.stringify({ ...bundle, contentDigest: changed.contentDigest }))

    await expect(auditStaticArtifact(changed)).rejects.toThrow('inconsistent fixture static artifact provenance')
  })

  it('rejects fixture identifiers embedded in a production bundle', async () => {
    const config = await seed({
      profile: 'production',
      script: 'export const hidden = "fixture-renderer";',
    })
    await expect(auditStaticArtifact(config)).rejects.toThrow('Known fixture content must not enter production')
  })

  it('rejects an exact fixture media copy despite a new filename and approved registration', async () => {
    const config = await seed({ profile: 'production' })
    const registered = await readFile(path.join(config.paths.publicDirectory, media), 'utf8')
    await save(checkout, 'tests/fixtures/content/public/media/profile/fixture-cv.pdf', registered)
    await expect(auditStaticArtifact(config)).rejects.toThrow(media + ': Known fixture media bytes must not enter production')
  })

  it('rejects a stale page, sourcemap or unexpected hashed binary, and altered approved media', async () => {
    const config = await seed()
    const { output } = config.paths
    await save(output, 'projects/stale/index.html', '<p>Deleted project.</p>')
    await save(output, 'assets/entry.js.map', '{}')
    await save(output, 'assets/extra-vKii88.woff2', 'unapproved')
    await save(output, media, 'replaced')
    const audited = auditStaticArtifact(config)
    await expect(audited).rejects.toThrow('projects/stale/index.html: Unexpected file')
    await expect(audited).rejects.toThrow('assets/entry.js.map: Forbidden source')
    await expect(audited).rejects.toThrow('assets/extra-vKii88.woff2: Unexpected file')
    await expect(audited).rejects.toThrow('Media bytes do not match')
  })

  it('rejects tampered page metadata, missing workers, and wrong sitemap canonicals', async () => {
    const config = await seed()
    const { output } = config.paths
    const projectPage = 'projects/hero/index.html'
    const old = await readFile(path.join(output, projectPage), 'utf8')
    await save(output, projectPage, old.replace('</head>', '<meta name="twitter:title" content="duplicate"></head>'))
    await rm(path.join(output, 'assets/worker.js'))
    const sitemapPath = path.join(output, 'sitemap.xml')
    await writeFile(sitemapPath, (await readFile(sitemapPath, 'utf8')).replace('projects/hero/', 'projects/unknown/'))

    const audited = auditStaticArtifact(config)
    await expect(audited).rejects.toThrow('duplicate, or incorrect metadata: twitter:title')
    await expect(audited).rejects.toThrow('Missing file for Worker')
    await expect(audited).rejects.toThrow('exact canonical URLs')
  })

  it('rejects external runtime loads but preserves plain external destination strings', async () => {
    const config = await seed({
      script: [
        'const outbound = "https://approved.custom-site.dev/profile";',
        'import("https:" + "//cdn.custom-site.dev/library.js");',
        'fetch("https:" + "//telemetry.custom-site.dev/ping");',
        'new Worker(new URL("/wrong-base/worker.js", import.meta.url));',
        'new Worker(new URL("./worker.js", "https://cdn.custom-site.dev/base/"));',
      ].join('\n'),
      css: '@import /* comment */ "//fonts.custom-site.dev/asset.css";',
    })
    const audited = auditStaticArtifact(config)
    await expect(audited).rejects.toThrow('External runtime URL in dynamic JavaScript module')
    await expect(audited).rejects.toThrow('External runtime URL in fetch')
    await expect(audited).rejects.toThrow('URL escapes the configured base in Worker')
    await expect(audited).rejects.toThrow('External runtime URL in Worker')
    await expect(audited).rejects.toThrow('External runtime URL in CSS import')
    await expect(audited).rejects.not.toThrow('approved.custom-site.dev')
  })

  it('resolves literal template spans and keeps an unverified browser target distinct from unrelated calls', async () => {
    const script = [
      'const displayed = "https://approved.custom-site.dev/profile";',
      'window.fetch(`https://${"external.custom-site.dev"}/resource-${1}`);',
      'globalThis.fetch(computeURL());',
      'this.index.fetch(key, limit);',
      'fetch();',
    ].join('\n')
    expect(scriptResources('entry.js', script)).toEqual({
      references: [{ value: 'https://external.custom-site.dev/resource-1', documentRelative: true, kind: 'fetch' }],
      computed: [{ kind: 'fetch', line: 3, status: 'unresolved' }],
    })
    const config = await seed({ script })
    await expect(auditStaticArtifact(config)).rejects.toThrow('entry.js:3: Unverified computed fetch target')
  })
})
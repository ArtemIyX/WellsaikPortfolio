import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import {
  approvedSegment, codePointOrder, contentPaths, inspectPath, listDirectory,
} from '../content/files'
import { isProductionOrigin } from '../content/site-origin'
import { inspectSitemap, inspectStaticPage } from './audit-pages'
import { cssResources, scriptResources } from './audit-resources'
import { bundleReceiptPath } from './bundle-receipt'
import { readStaticReceipt, routeFilePath, staticBuildPaths, type StaticConfig } from './config'

const maxTextBytes = 32 * 1024 * 1024
const forbiddenFile = /\.(?:map|md|mdx|markdown|ts|tsx|vue|bak|backup|pem|key)$/i
const fixtureMarkers = [
  'portfolio engine browser fixture', 'fixture portfolio', 'fixture.example.com', 'fixture@example.com',
  'fixture-renderer', 'fixture-visualizer', 'fixture-toolkit', 'fixture-studio', 'fixture-cv.pdf',
  'fixture-case-study', 'fixture-engineer', 'synthetic portfolio content for local integration tests',
]
const privateKey = /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/
const githubToken = /\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{80,90})\b/
const mapDirective = /^\s*\/\/[#@]\s*sourceMappingURL\s*=|\/\*[#@]\s*sourceMappingURL\s*=\s*[^*]+\*\/\s*$/m

type Report = (file: string, message: string) => void

const bundleReceiptSchema = z.strictObject({
  schemaVersion: z.literal(1),
  profile: z.enum(['production', 'fixture']),
  basePath: z.string(),
  files: z.array(z.strictObject({
    path: z.string(),
    bytes: z.number().int().positive(),
    digest: z.string().regex(/^[a-f0-9]{64}$/),
  })).min(1),
})

function pathInside(root: string, file: string) {
  if (!file.split('/').every(approvedSegment)) throw new Error('Invalid artifact path: ' + file)
  return path.join(root, ...file.split('/'))
}

async function fileDigest(file: string) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

async function fixtureMediaDigests(checkout: string) {
  const digests = new Set<string>()

  async function visit(directory: string) {
    for (const entry of await listDirectory(checkout, directory)) {
      if (!approvedSegment(entry.name)) continue
      const file = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        await visit(file)
      } else if (entry.isFile()) {
        await inspectPath(checkout, file, 'file')
        digests.add(await fileDigest(file))
      }
    }
  }

  await visit(contentPaths(checkout, 'fixture').media)
  return digests
}

async function readText(file: string) {
  if ((await lstat(file)).size > maxTextBytes) throw new Error('Artifact text exceeds the audit parser limit')
  return readFile(file, 'utf8')
}

async function artifactFiles(config: StaticConfig, report: Report) {
  const { paths } = config
  await inspectPath(paths.checkout, paths.output, 'directory')
  const files = new Set<string>()

  async function visit(directory: string, prefix: string) {
    for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => codePointOrder(a.name, b.name))) {
      const file = prefix + entry.name
      if (!approvedSegment(entry.name) || forbiddenFile.test(entry.name)) {
        report(file, 'Forbidden source, private, or development artifact')
      } else if (entry.isDirectory()) {
        await visit(path.join(directory, entry.name), file + '/')
      } else if (entry.isFile()) {
        files.add(file)
      } else {
        report(file, 'Artifact must be a regular file or directory')
      }
    }
  }

  await visit(paths.output, '')
  return files
}

async function approvedNotices(config: StaticConfig) {
  const { checkout, publicDirectory } = config.paths
  const files: string[] = []
  for (const [directory, namePattern] of [
    ['fonts', /^LICENSES\.txt$/],
    ['licenses', /^[A-Za-z0-9][A-Za-z0-9._-]*\.txt$/],
  ] as const) {
    for (const entry of await listDirectory(checkout, path.join(publicDirectory, directory))) {
      if (entry.isFile() && namePattern.test(entry.name)) files.push(directory + '/' + entry.name)
    }
  }
  return files
}

function checkReleaseText(text: string, file: string, config: StaticConfig, report: Report) {
  if (mapDirective.test(text)) report(file, 'Source map directive is forbidden')
  if (privateKey.test(text) || githubToken.test(text)) {
    report(file, 'Possible credential material in a public artifact')
  }
  if (config.profile === 'production') {
    const normalized = text.toLowerCase()
    if (fixtureMarkers.some((marker) => normalized.includes(marker))) {
      report(file, 'Known fixture content must not enter production')
    }
  }
}

function checkReference(options: {
  value: string
  kind: string
  ownUrl: string
  base: string
  files: ReadonlySet<string>
  report: (message: string) => void
  inline?: boolean
  module?: boolean
  documentRelative?: boolean
}) {
  const { kind, ownUrl, base, files, report, inline, documentRelative } = options
  const value = options.value.trim()
  if (inline && (value.startsWith('#') || /^data:(?:image|font|audio|video)\//i.test(value))) return

  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(value)) {
    report('External runtime URL in ' + kind + ': ' + value)
    return
  }
  if (!value || /[\\\s%]/.test(value) || value.split(/[/?#]/).includes('..') ||
    (options.module && !value.startsWith('/') && !value.startsWith('./')) ||
    (documentRelative && !value.startsWith('/'))) {
    report('Invalid local ' + kind + ' URL: ' + value)
    return
  }

  const root = 'https://artifact.invalid'
  const { pathname } = new URL(value, root + ownUrl)
  if (!pathname.startsWith(base)) {
    report('URL escapes the configured base in ' + kind + ': ' + value)
  } else if (!files.has(pathname.slice(base.length))) {
    report('Missing file for ' + kind + ': ' + value)
  }
}

function identicalArrays(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && left.every((value, index) => value === right[index])
}

export async function auditStaticArtifact(config: StaticConfig) {
  const { paths, profile, routes, assets, catalog: { site } } = config
  const issues: string[] = []
  const reviewRequired: string[] = []
  const report: Report = (file, message) => { issues.push(file + ': ' + message) }
  const routePages = new Map(routes.map((route) => [routeFilePath(route.path), route]))
  const routeFiles = [...routePages.keys()].sort(codePointOrder)
  const knownRoutes = new Set(routes.map((route) => site.basePath + route.path.slice(1)))

  const profilePaths = staticBuildPaths(paths.checkout, profile)
  for (const key of ['output', 'generated', 'receipt', 'publicDirectory'] as const) {
    if (paths[key] !== profilePaths[key]) throw new Error('Artifact paths do not match the ' + profile + ' profile')
  }
  if (profile === 'production' && !isProductionOrigin(site.publicOrigin)) {
    throw new Error('Release audit requires the actual HTTPS site origin')
  }

  const receipt = await readStaticReceipt(paths)
  if (!receipt || receipt.profile !== profile || receipt.basePath !== site.basePath ||
    receipt.publicOrigin !== site.publicOrigin ||
    !identicalArrays([...receipt.routeFiles].sort(codePointOrder), routeFiles)) {
    throw new Error('Missing or inconsistent ' + profile + ' static artifact provenance')
  }

  const bundlePath = bundleReceiptPath(paths.checkout, profile)
  await inspectPath(paths.checkout, bundlePath, 'file')
  const bundle = bundleReceiptSchema.parse(JSON.parse(await readText(bundlePath)))
  if (bundle.profile !== profile || bundle.basePath !== site.basePath) {
    throw new Error('Vite bundle provenance does not match the ' + profile + ' artifact')
  }

  const expected = new Set([...routeFiles, '404.html', 'sitemap.xml'])
  const bundleFiles = new Map(bundle.files.map((file) => [file.path, file]))
  if (bundleFiles.size !== bundle.files.length) throw new Error('Duplicate Vite bundle receipt paths')
  for (const { path: file } of bundle.files) {
    pathInside(paths.output, file)
    if (!file.startsWith('assets/') || expected.has(file)) {
      throw new Error('Unexpected Vite bundle path: ' + file)
    }
    expected.add(file)
  }
  for (const asset of assets) {
    pathInside(paths.output, asset.path)
    if (expected.has(asset.path)) throw new Error('Duplicate public asset path: ' + asset.path)
    expected.add(asset.path)
  }
  const notices = await approvedNotices(config)
  for (const notice of notices) {
    if (expected.has(notice)) throw new Error('Duplicate public notice path: ' + notice)
    expected.add(notice)
  }

  const files = await artifactFiles(config, report)
  for (const file of expected) if (!files.has(file)) report(file, 'Required artifact is missing')
  for (const file of files) {
    if (!expected.has(file)) report(file, 'Unexpected file outside the Vite bundle and approved public assets')
    if (profile === 'production' && fixtureMarkers.some((marker) => file.toLowerCase().includes(marker))) {
      report(file, 'Known fixture file must not enter production')
    }
  }

  const fixtureMedia = profile === 'production' && assets.length
    ? await fixtureMediaDigests(paths.checkout)
    : new Set<string>()
  for (const asset of assets) {
    if (!files.has(asset.path)) continue
    const builtFile = pathInside(paths.output, asset.path)
    const sourceFile = pathInside(paths.publicDirectory, asset.path)
    await inspectPath(paths.checkout, sourceFile, 'file')
    const digest = await fileDigest(builtFile)
    if ((await lstat(builtFile)).size !== asset.bytes || (await lstat(sourceFile)).size !== asset.bytes ||
      digest !== await fileDigest(sourceFile)) {
      report(asset.path, 'Media bytes do not match the approved source and manifest')
    }
    if (fixtureMedia.has(digest)) report(asset.path, 'Known fixture media bytes must not enter production')
  }

  for (const file of notices) {
    if (files.has(file) &&
      await fileDigest(pathInside(paths.output, file)) !== await fileDigest(pathInside(paths.publicDirectory, file))) {
      report(file, 'Published notice does not match the approved source')
    }
  }

  for (const [file, bundleFile] of bundleFiles) {
    if (!files.has(file)) continue
    const absolute = pathInside(paths.output, file)
    if ((await lstat(absolute)).size !== bundleFile.bytes || await fileDigest(absolute) !== bundleFile.digest) {
      report(file, 'Vite bundle bytes do not match the build receipt')
    }
    if (!/\.(?:m?js|css|svg)$/i.test(file)) continue

    const text = await readText(absolute)
    checkReleaseText(text, file, config, report)
    const script = /\.m?js$/.test(file) ? scriptResources(file, text) : undefined
    const resources = file.endsWith('.css') ? cssResources(text) : script?.references ?? []
    for (const resource of script?.computed ?? []) {
      const location = file + ':' + resource.line
      if (resource.status === 'unresolved') {
        report(location, 'Unverified computed ' + resource.kind + ' target')
      } else if (resource.status === 'pinia-file-saver') {
        reviewRequired.push(location + ': Pinia FileSaver contains a computed XMLHttpRequest target. Verify runtime requests stay same-origin.')
      }
    }
    for (const resource of resources) {
      checkReference({
        ...resource,
        ownUrl: site.basePath + file,
        base: site.basePath,
        files,
        report: (message) => report(file, message),
      })
    }
  }

  if (files.has('index.html') &&
      await fileDigest(pathInside(paths.output, 'index.html')) !== receipt.rootDigest) {
    report('index.html', 'Artifact does not match the emitted root receipt')
  }

  for (const file of [...routeFiles, '404.html']) {
    if (!files.has(file)) continue
    const metadata = routePages.get(file)
    const ownUrl = site.basePath + (metadata ? metadata.path.slice(1) : file)
    const html = await readText(pathInside(paths.output, file))
    checkReleaseText(html, file, config, report)
    inspectStaticPage({
      html,
      metadata,
      knownRoutes,
      base: site.basePath,
      report: (message) => report(file, message),
      checkUrl: (value, kind, inline) => checkReference({
        value, kind, ownUrl, inline, base: site.basePath, files,
        report: (message) => report(file, message),
      }),
    })
  }

  if (files.has('sitemap.xml')) {
    const sitemap = await readText(pathInside(paths.output, 'sitemap.xml'))
    checkReleaseText(sitemap, 'sitemap.xml', config, report)
    inspectSitemap(sitemap, routes.map((route) => route.canonical), (message) => report('sitemap.xml', message))
  }

  if (issues.length) throw new Error(issues.join('\n'))
  return { profile, routes: routes.length, assets: assets.length, files: files.size, reviewRequired }
}
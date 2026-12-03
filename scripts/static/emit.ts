import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { inspectPath, isMissing } from '../content/files'
import {
  readStaticReceipt,
  routeFilePath,
  staticBuildPaths,
  type StaticConfig,
  type StaticReceipt,
} from './config'
import { inspectShell, renderNotFound, renderRoute, renderSitemap } from './html'

function digest(content: string) {
  return createHash('sha256').update(content).digest('hex')
}

function sameSite(receipt: StaticReceipt, config: StaticConfig) {
  const { site } = config.catalog
  return (
    receipt.profile === config.profile &&
    receipt.basePath === site.basePath &&
    receipt.publicOrigin === site.publicOrigin
  )
}

async function ensureDirectory(checkout: string, directory: string) {
  try {
    await inspectPath(checkout, directory, 'directory')
  } catch (error) {
    if (!isMissing(error)) throw error
    await ensureDirectory(checkout, path.dirname(directory))
    await mkdir(directory)
    await inspectPath(checkout, directory, 'directory')
  }
}

async function existingFile(checkout: string, file: string) {
  try {
    await inspectPath(checkout, file, 'file')
    return true
  } catch (error) {
    if (!isMissing(error)) throw error
    return false
  }
}

async function replaceFile(file: string, contents: string) {
  const temp = path.join(path.dirname(file), '.' + path.basename(file) + '-' + randomUUID())
  await writeFile(temp, contents, { flag: 'wx' })
  try {
    await rename(temp, file)
  } finally {
    await unlink(temp).catch((error: unknown) => {
      if (!isMissing(error)) throw error
    })
  }
}

export async function emitStaticSite(config: StaticConfig): Promise<StaticReceipt> {
  const { paths, catalog, routes, profile } = config
  const expectedPaths = staticBuildPaths(paths.checkout, profile)
  for (const key of ['output', 'generated', 'receipt'] as const) {
    if (paths[key] !== expectedPaths[key])
      throw new Error('Static output must use the configured build profile paths')
  }

  const rootFile = path.join(paths.output, 'index.html')
  await inspectPath(paths.checkout, rootFile, 'file')
  const template = await readFile(rootFile, 'utf8')
  const { site } = catalog
  const shell = inspectShell(template, site.basePath)
  const previous = await readStaticReceipt(paths)
  const priorSite = previous && sameSite(previous, config) ? previous : undefined
  if (
    shell.profile !== undefined
      ? shell.profile !== profile
      : priorSite?.rootDigest !== digest(template)
  ) {
    throw new Error('Static shell build profile or provenance does not match the requested output')
  }

  await Promise.all(
    shell.assetUrls.map((url) =>
      inspectPath(paths.checkout, path.join(paths.output, url.slice(site.basePath.length)), 'file'),
    ),
  )

  const pages = new Map(
    routes.map((route) => [routeFilePath(route.path), renderRoute(template, route, catalog)]),
  )
  const rootHtml = pages.get('index.html')
  if (!rootHtml) throw new Error('Missing root static route')
  const receipt: StaticReceipt = {
    schemaVersion: 1,
    profile,
    basePath: site.basePath,
    publicOrigin: site.publicOrigin,
    routeFiles: [...pages.keys()],
    rootDigest: digest(rootHtml),
  }

  const nonEntry: [relative: string, content: string][] = [
    ...[...pages].filter(([relative]) => relative !== 'index.html'),
    ['404.html', renderNotFound(site, shell)],
    ['sitemap.xml', renderSitemap(routes)],
  ]
  const writes = nonEntry.map(([relative, content]) => ({
    file: path.join(paths.output, relative),
    content,
  }))
  const stale = []
  for (const relative of priorSite?.routeFiles ?? []) {
    if (pages.has(relative)) continue
    const file = path.join(paths.output, relative)
    if (await existingFile(paths.checkout, file)) stale.push(file)
  }
  for (const { file } of writes) await existingFile(paths.checkout, file)

  // Publish the entry and private receipt only once the route files are complete.
  for (const { file, content } of writes) {
    await ensureDirectory(paths.checkout, path.dirname(file))
    await replaceFile(file, content)
  }
  for (const file of stale) await unlink(file)
  await ensureDirectory(paths.checkout, path.dirname(paths.receipt))
  await replaceFile(rootFile, rootHtml)
  await replaceFile(paths.receipt, JSON.stringify(receipt, null, 2) + '\n')
  return receipt
}

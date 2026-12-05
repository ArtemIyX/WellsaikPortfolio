import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises'
import path from 'node:path'
import { inspectPath, isMissing } from '../content/files'
import { readMatchingBundleReceipt } from './bundle-provenance'
import {
  readStaticPublication,
  readStaticReceipt,
  routeFilePath,
  staticBuildPaths,
  staticPublicationPath,
  type RecordedStaticReceipt,
  type StaticConfig,
  type StaticPublication,
  type StaticReceipt,
} from './config'
import { inspectShell, renderNotFound, renderRoute, renderSitemap } from './html'

function digest(content: string | Buffer) {
  return createHash('sha256').update(content).digest('hex')
}

function sameSite(receipt: RecordedStaticReceipt, config: StaticConfig) {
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

async function replaceFile(stagingDirectory: string, file: string, contents: string) {
  const temp = path.join(stagingDirectory, '.static-' + randomUUID() + '.tmp')
  const handle = await open(temp, 'wx')
  try {
    try {
      await handle.writeFile(contents)
      await handle.sync()
    } finally {
      await handle.close()
    }
    await rename(temp, file)
  } finally {
    await unlink(temp).catch((error: unknown) => {
      if (!isMissing(error)) throw error
    })
  }
}

export async function emitStaticSite(config: StaticConfig): Promise<StaticReceipt> {
  const { paths, catalog, routes, profile, contentDigest } = config
  const expectedPaths = staticBuildPaths(paths.checkout, profile)
  for (const key of ['output', 'generated', 'receipt'] as const) {
    if (paths[key] !== expectedPaths[key])
      throw new Error('Static output must use the configured build profile paths')
  }

  await readMatchingBundleReceipt(config)
  const rootFile = path.join(paths.output, 'index.html')
  await inspectPath(paths.checkout, rootFile, 'file')
  const template = await readFile(rootFile, 'utf8')
  const { site } = catalog
  const shell = inspectShell(template, site.basePath)
  const [previous, pending] = await Promise.all([
    readStaticReceipt(paths),
    readStaticPublication(paths),
  ])
  const priorSite = previous && sameSite(previous, config) ? previous : undefined
  const pendingSite = pending && sameSite(pending.receipt, config) ? pending : undefined
  const rootDigest = digest(template)
  const pendingReceipt = pendingSite?.receipt
  const recovered =
    pendingSite?.prepared &&
    pendingReceipt?.schemaVersion === 2 &&
    pendingReceipt.contentDigest === contentDigest &&
    pendingReceipt.rootDigest === rootDigest
      ? pendingReceipt
      : undefined
  const committedRoot =
    priorSite?.schemaVersion === 2 &&
    priorSite.contentDigest === contentDigest &&
    priorSite.rootDigest === rootDigest
  if (shell.profile !== undefined ? shell.profile !== profile : !recovered && !committedRoot) {
    throw new Error('Static shell build profile or provenance does not match the requested output. Rebuild the Vite shell.')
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
    schemaVersion: 2,
    profile,
    basePath: site.basePath,
    contentDigest,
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
  const priorRoutes = new Set(priorSite?.routeFiles)
  const previousFiles = new Set([...priorRoutes, ...(pendingSite?.receipt.routeFiles ?? [])])
  for (const relative of previousFiles) {
    if (pages.has(relative)) continue
    const file = path.join(paths.output, relative)
    if (!(await existingFile(paths.checkout, file))) continue
    if (priorRoutes.has(relative) || digest(await readFile(file)) === pendingSite?.routeDigests[relative]) {
      stale.push(file)
    }
  }
  for (const { file } of writes) await existingFile(paths.checkout, file)

  const publicationFile = staticPublicationPath(paths)
  // Stage outside the artifact so an interrupted write leaves no public temporary file.
  const stagingDirectory = path.dirname(publicationFile)
  await ensureDirectory(paths.checkout, stagingDirectory)
  const publish = (file: string, contents: string) => replaceFile(stagingDirectory, file, contents)
  // Persist the recovered root's provenance before replacing its journal.
  if (recovered) await publish(paths.receipt, JSON.stringify(recovered, null, 2) + '\n')
  // Finish cleanup while the old journal still records every previous route.
  for (const file of stale) await unlink(file)
  const publication: StaticPublication = {
    receipt,
    prepared: false,
    routeDigests: Object.fromEntries([...pages].map(([file, html]) => [file, digest(html)])),
  }
  await publish(publicationFile, JSON.stringify(publication, null, 2) + '\n')

  for (const { file, content } of writes) {
    await ensureDirectory(paths.checkout, path.dirname(file))
    await publish(file, content)
  }
  // The pending digest can authorize the new root once all other files are complete.
  await publish(publicationFile, JSON.stringify({ ...publication, prepared: true }, null, 2) + '\n')
  await publish(rootFile, rootHtml)
  await publish(paths.receipt, JSON.stringify(receipt, null, 2) + '\n')
  await unlink(publicationFile)
  return receipt
}

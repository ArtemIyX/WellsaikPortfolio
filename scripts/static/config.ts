import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import type { RouteMetadata } from '../../src/domain/content/catalog-types'
import {
  assetRecordSchema,
  idSchema,
  siteConfigSchema,
  type AssetRecord,
} from '../../src/domain/content/schema'
import { workspaces } from '../../src/router/routes'
import {
  codePointOrder,
  contentPaths,
  inspectPath,
  isMissing,
  sourceId,
  type ContentProfile,
} from '../content/files'
import { isProductionOrigin } from '../content/site-origin'
import { readGeneratedSnapshot } from '../content/snapshot'

export type { ContentProfile } from '../content/files'

export function staticBuildPaths(checkout: string, profile: ContentProfile) {
  const root = path.resolve(checkout)
  const cache = path.join(root, 'node_modules', '.cache', 'portfolio-engine')
  const content = contentPaths(root, profile)
  return {
    checkout: root,
    output: profile === 'fixture' ? path.join(cache, profile) : path.join(root, 'dist'),
    generated: content.output,
    receipt: path.join(cache, 'static-' + profile + '.json'),
    publicDirectory: path.dirname(content.media),
  }
}

const authoredText = z.string().refine((value) => value.trim().length > 0)

const catalogSchema = z.object({
  site: siteConfigSchema,
  profile: z.object({ name: authoredText }),
  projects: z.array(z.object({ id: idSchema, title: authoredText })),
  studios: z.array(z.object({ id: idSchema, name: authoredText })),
})

const routeSchema = z.strictObject({
  path: z.string(),
  title: authoredText,
  description: authoredText,
  canonical: z.string(),
  imageUrl: z.string().optional(),
  imageAlt: authoredText.optional(),
})

const digestSchema = z.string().regex(/^[a-f0-9]{64}$/)

const legacyReceiptSchema = z.strictObject({
  schemaVersion: z.literal(1),
  profile: z.enum(['production', 'fixture']),
  basePath: z.string(),
  publicOrigin: z.string(),
  routeFiles: z.array(z.string()),
  rootDigest: digestSchema,
})

const receiptSchema = legacyReceiptSchema.extend({
  schemaVersion: z.literal(2),
  contentDigest: digestSchema,
})

const recordedReceiptSchema = z.discriminatedUnion('schemaVersion', [legacyReceiptSchema, receiptSchema])

const publicationSchema = z.strictObject({
  receipt: recordedReceiptSchema,
  prepared: z.boolean(),
  routeDigests: z.record(z.string(), digestSchema),
})

export interface StaticConfig {
  profile: ContentProfile
  paths: ReturnType<typeof staticBuildPaths>
  contentDigest: string
  catalog: z.infer<typeof catalogSchema>
  routes: readonly RouteMetadata[]
  assets: readonly AssetRecord[]
}

export type StaticReceipt = z.infer<typeof receiptSchema>
export type RecordedStaticReceipt = z.infer<typeof recordedReceiptSchema>
export type StaticPublication = z.infer<typeof publicationSchema>

const workspacePaths = new Set<string>(workspaces.map(({ path }) => path))

export function routeFilePath(route: string): string {
  if (route === '/') return 'index.html'
  if (workspacePaths.has(route)) return route.slice(1) + 'index.html'

  const document = /^\/(?:projects|career\/studios)\/([^/]+)\/$/.exec(route)?.[1]
  if (!document || !sourceId(document)) throw new Error('Invalid static route path: ' + route)
  return route.slice(1) + 'index.html'
}

function expectedRoutePaths(catalog: StaticConfig['catalog']) {
  const paths = [
    ...workspacePaths,
    ...catalog.projects.map(({ id }) => '/projects/' + id + '/'),
    ...catalog.studios.map(({ id }) => '/career/studios/' + id + '/'),
  ]
  if (new Set(paths).size !== paths.length) throw new Error('Duplicate catalog static route')
  return new Set(paths)
}

export function parseStaticConfig(input: {
  checkout: string
  profile: ContentProfile
  contentDigest: string
  catalog: unknown
  routes: unknown
  assets: unknown
}): StaticConfig {
  const catalog = catalogSchema.parse(input.catalog)
  const routes = z.array(routeSchema).parse(input.routes)
  const assets = z.array(assetRecordSchema).parse(input.assets)
  const { site } = catalog

  if (input.profile === 'production' && !isProductionOrigin(site.publicOrigin)) {
    throw new Error('Production static output requires the actual HTTPS site origin')
  }

  const remaining = expectedRoutePaths(catalog)
  const approvedShareImages = new Set(
    assets.flatMap((asset) =>
      asset.kind === 'image' ? [new URL(site.basePath + asset.path, site.publicOrigin).href] : [],
    ),
  )

  for (const route of routes) {
    routeFilePath(route.path)
    if (!remaining.delete(route.path)) {
      throw new Error('Duplicate or unexpected static route: ' + route.path)
    }
    const canonical = new URL(site.basePath + route.path.slice(1), site.publicOrigin).href
    if (canonical !== route.canonical) {
      throw new Error(
        'Canonical URL must match the configured origin, base and route: ' + route.path,
      )
    }
    if (
      (route.imageUrl !== undefined && !approvedShareImages.has(route.imageUrl)) ||
      (route.imageAlt !== undefined && route.imageUrl === undefined)
    ) {
      throw new Error('Static route share image must reference an approved image: ' + route.path)
    }
  }
  if (remaining.size)
    throw new Error('Missing static routes: ' + [...remaining].sort(codePointOrder).join(', '))

  return {
    profile: input.profile,
    paths: staticBuildPaths(input.checkout, input.profile),
    contentDigest: digestSchema.parse(input.contentDigest),
    catalog,
    routes: routes.sort((a, b) => codePointOrder(a.path, b.path)),
    assets,
  }
}

async function readJson(checkout: string, file: string): Promise<unknown> {
  await inspectPath(checkout, file, 'file')
  return JSON.parse(await readFile(file, 'utf8'))
}

export async function readStaticConfig(checkout: string, profile: ContentProfile) {
  const paths = staticBuildPaths(checkout, profile)
  const snapshot = await readGeneratedSnapshot(paths.checkout, paths.generated)
  function readManifest(name: string): unknown {
    const file = snapshot.files.get(name)
    if (!file) throw new Error('Missing generated manifest: ' + name)
    return JSON.parse(file.toString('utf8'))
  }
  return parseStaticConfig({
    checkout,
    profile,
    contentDigest: snapshot.digest,
    catalog: readManifest('catalog.json'),
    routes: readManifest('route-manifest.json'),
    assets: readManifest('asset-manifest.json'),
  })
}

export function staticPublicationPath(paths: StaticConfig['paths']) {
  return paths.receipt + '.pending'
}

async function readOptionalJson(checkout: string, file: string) {
  try {
    return await readJson(checkout, file)
  } catch (error) {
    if (isMissing(error)) return undefined
    throw error
  }
}

function validateReceiptRoutes(receipt: RecordedStaticReceipt) {
  if (
    !receipt.routeFiles.includes('index.html') ||
    new Set(receipt.routeFiles).size !== receipt.routeFiles.length
  ) {
    throw new Error('Invalid static artifact receipt routes')
  }
  for (const file of receipt.routeFiles) {
    if (routeFilePath('/' + file.slice(0, -'index.html'.length)) !== file) {
      throw new Error('Invalid static artifact receipt filename')
    }
  }
  return receipt
}

export async function readStaticReceipt(paths: StaticConfig['paths']) {
  const raw = await readOptionalJson(paths.checkout, paths.receipt)
  return raw === undefined ? undefined : validateReceiptRoutes(recordedReceiptSchema.parse(raw))
}

export async function readStaticPublication(paths: StaticConfig['paths']) {
  const raw = await readOptionalJson(paths.checkout, staticPublicationPath(paths))
  if (raw === undefined) return undefined

  const publication = publicationSchema.parse(raw)
  validateReceiptRoutes(publication.receipt)
  const routeFiles = publication.receipt.routeFiles
  if (
    Object.keys(publication.routeDigests).length !== routeFiles.length ||
    routeFiles.some((file) => !Object.hasOwn(publication.routeDigests, file)) ||
    publication.routeDigests['index.html'] !== publication.receipt.rootDigest
  ) {
    throw new Error('Invalid static publication route digests')
  }
  return publication
}

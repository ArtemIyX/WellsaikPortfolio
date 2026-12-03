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

const receiptSchema = z.strictObject({
  schemaVersion: z.literal(1),
  profile: z.enum(['production', 'fixture']),
  basePath: z.string(),
  publicOrigin: z.string(),
  routeFiles: z.array(z.string()),
  rootDigest: z.string().regex(/^[a-f0-9]{64}$/),
})

export interface StaticConfig {
  profile: ContentProfile
  paths: ReturnType<typeof staticBuildPaths>
  catalog: z.infer<typeof catalogSchema>
  routes: readonly RouteMetadata[]
  assets: readonly AssetRecord[]
}

export type StaticReceipt = z.infer<typeof receiptSchema>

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
  const [catalog, routes, assets] = await Promise.all([
    readJson(paths.checkout, path.join(paths.generated, 'catalog.json')),
    readJson(paths.checkout, path.join(paths.generated, 'route-manifest.json')),
    readJson(paths.checkout, path.join(paths.generated, 'asset-manifest.json')),
  ])
  return parseStaticConfig({ checkout, profile, catalog, routes, assets })
}

export async function readStaticReceipt(
  paths: StaticConfig['paths'],
): Promise<StaticReceipt | undefined> {
  let raw: unknown
  try {
    raw = await readJson(paths.checkout, paths.receipt)
  } catch (error) {
    if (isMissing(error)) return undefined
    throw error
  }

  const receipt = receiptSchema.parse(raw)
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

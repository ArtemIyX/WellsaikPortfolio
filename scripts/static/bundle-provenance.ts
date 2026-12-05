import { lstat, readFile } from 'node:fs/promises'
import { z } from 'zod'
import { inspectPath, isMissing } from '../content/files'
import { bundleReceiptPath } from './bundle-receipt'
import type { StaticConfig } from './config'

const maxBundleReceiptBytes = 32 * 1024 * 1024
const digest = z.string().regex(/^[a-f0-9]{64}$/)
const bundleReceiptSchema = z.strictObject({
  schemaVersion: z.literal(2),
  profile: z.enum(['production', 'fixture']),
  basePath: z.string(),
  contentDigest: digest,
  files: z.array(z.strictObject({
    path: z.string(),
    bytes: z.number().int().positive(),
    digest,
  })).min(1),
})

export async function readMatchingBundleReceipt(config: StaticConfig) {
  const { paths, profile, catalog, contentDigest } = config
  const bundlePath = bundleReceiptPath(paths.checkout, profile)
  const rebuild = 'Rebuild with npm run ' + (profile === 'fixture' ? 'build:fixture.' : 'build.')
  let raw: unknown
  try {
    await inspectPath(paths.checkout, bundlePath, 'file')
    if ((await lstat(bundlePath)).size > maxBundleReceiptBytes) {
      throw new Error('Vite bundle receipt exceeds the parser limit. ' + rebuild)
    }
    raw = JSON.parse(await readFile(bundlePath, 'utf8'))
  } catch (error) {
    if (isMissing(error) || error instanceof SyntaxError) {
      throw new Error('Missing or invalid Vite bundle receipt. ' + rebuild, { cause: error })
    }
    throw error
  }
  const parsed = bundleReceiptSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error('Invalid Vite bundle receipt or unsupported version. ' + rebuild, { cause: parsed.error })
  }
  const bundle = parsed.data
  if (bundle.profile !== profile || bundle.basePath !== catalog.site.basePath) {
    throw new Error('Vite bundle provenance does not match the ' + profile + ' artifact. ' + rebuild)
  }
  if (bundle.contentDigest !== contentDigest) {
    throw new Error('Vite bundle was built from different generated content. ' + rebuild)
  }
  return bundle
}

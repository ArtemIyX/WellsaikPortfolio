import { createHash, randomUUID } from 'node:crypto'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Plugin } from 'vite'
import { codePointOrder, type ContentProfile } from '../content/files.ts'

export interface BundleFile {
  path: string
  bytes: number
  digest: string
}

export function bundleReceiptPath(checkout: string, profile: ContentProfile) {
  return path.join(checkout, 'node_modules', '.cache', 'portfolio-engine', `static-${profile}-bundle.json`)
}

export function sha256(contents: string | Uint8Array) {
  return createHash('sha256').update(contents).digest('hex')
}

export function recordStaticBundle(
  checkout: string,
  profile: ContentProfile,
  basePath: string,
  outputDirectory: string,
  contentDigest: string,
): Plugin {
  const receipt = bundleReceiptPath(checkout, profile)
  const expectedOutput = path.resolve(checkout, outputDirectory)

  return {
    name: 'portfolio-static-bundle-receipt',
    apply: 'build',
    writeBundle: {
      order: 'post',
      async handler({ dir }, bundle) {
        if (!dir || path.resolve(checkout, dir) !== expectedOutput) return

        const files: BundleFile[] = Object.values(bundle)
          .filter(({ fileName }) => fileName !== 'index.html')
          .map((file) => {
            const contents = file.type === 'chunk' ? file.code : file.source
            return { path: file.fileName, bytes: Buffer.byteLength(contents), digest: sha256(contents) }
          })
          .sort((a, b) => codePointOrder(a.path, b.path))

        await mkdir(path.dirname(receipt), { recursive: true })
        const temporary = `${receipt}.${randomUUID()}.tmp`
        try {
          await writeFile(temporary, JSON.stringify({ schemaVersion: 2, profile, basePath, contentDigest, files }, null, 2) + '\n', {
            flag: 'wx',
          })
          await rename(temporary, receipt)
        } finally {
          await rm(temporary, { force: true })
        }
      },
    },
  }
}
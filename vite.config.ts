import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig, normalizePath, type Plugin } from 'vite'
import { siteConfigSchema } from './src/domain/content/schema.ts'
import { readGeneratedSnapshot, type GeneratedSnapshot } from './scripts/content/snapshot.ts'
import { recordStaticBundle } from './scripts/static/bundle-receipt.ts'

export function buildSnapshotPlugin(directory: string, files: GeneratedSnapshot['files']): Plugin {
  function relativeModule(file: string) {
    if (!path.isAbsolute(file)) return undefined
    const relative = normalizePath(path.relative(directory, file))
    return relative && relative !== '..' && !relative.startsWith('../') && !path.isAbsolute(relative)
      ? relative
      : undefined
  }

  return {
    name: 'portfolio-content-snapshot',
    enforce: 'pre',
    resolveId(source, importer) {
      const prefix = '@content/'
      const fromAlias = source.startsWith(prefix)
      let file: string
      if (fromAlias) {
        file = path.resolve(directory, source.slice(prefix.length))
      } else if (
        (source.startsWith('./') || source.startsWith('../')) &&
        importer &&
        relativeModule(importer)
      ) {
        file = path.resolve(path.dirname(importer), source)
      } else {
        return
      }

      // Keep original module IDs so generated loader imports can still resolve
      // authored Vue presentations relative to their original directory.
      const relative = relativeModule(file)
      if (!fromAlias && !relative) return
      if (relative && files.has(relative)) return normalizePath(file)
      if (relative && files.has(relative + '.ts')) return normalizePath(file + '.ts')
      this.error(`Generated module is missing from the build snapshot: ${source}`)
    },
    load(id) {
      const relative = relativeModule(id)
      if (!relative) return
      const contents = files.get(relative)
      if (!contents) this.error(`Generated module is missing from the build snapshot: ${relative}`)
      return contents.toString('utf8')
    },
  }
}

export default defineConfig(async ({ command, mode }) => {
  const checkout = fileURLToPath(new URL('.', import.meta.url))
  const profile = mode === 'fixture' ? 'fixture' : 'production'
  const generated = fileURLToPath(new URL(`./src/generated/${profile}/`, import.meta.url))
  const output = profile === 'fixture' ? 'node_modules/.cache/portfolio-engine/fixture' : 'dist'
  let base: string
  let snapshot: GeneratedSnapshot | undefined

  try {
    if (command === 'build') snapshot = await readGeneratedSnapshot(checkout, generated)
    const catalogBytes = snapshot
      ? snapshot.files.get('catalog.json')
      : await readFile(path.join(generated, 'catalog.json'))
    if (!catalogBytes) throw new Error('Generated content is missing catalog.json')
    const catalog: unknown = JSON.parse(catalogBytes.toString('utf8'))
    const site =
      catalog && typeof catalog === 'object' && 'site' in catalog ? catalog.site : undefined
    base = siteConfigSchema.parse(site).basePath
  } catch (error) {
    throw new Error(`Generate valid ${profile} content before starting Vite in ${mode} mode.`, {
      cause: error,
    })
  }

  return {
    base,
    plugins: [
      vue(),
      snapshot && buildSnapshotPlugin(generated, snapshot.files),
      snapshot && recordStaticBundle(checkout, profile, base, output, snapshot.digest),
    ],
    publicDir: profile === 'fixture' ? 'tests/fixtures/content/public' : 'public',
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        ...(!snapshot && { '@content': generated }),
      },
    },
    build: {
      outDir: output,
      emptyOutDir: true,
    },
  }
})

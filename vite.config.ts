import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { siteConfigSchema } from './src/domain/content/schema.ts'
import { recordStaticBundle } from './scripts/static/bundle-receipt.ts'

export default defineConfig(({ mode }) => {
  const profile = mode === 'fixture' ? 'fixture' : 'production'
  const generated = new URL(`./src/generated/${profile}/`, import.meta.url)
  const output = profile === 'fixture' ? 'node_modules/.cache/portfolio-engine/fixture' : 'dist'
  let base: string

  try {
    const catalog: unknown = JSON.parse(readFileSync(new URL('catalog.json', generated), 'utf8'))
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
    plugins: [vue(), recordStaticBundle(fileURLToPath(new URL('.', import.meta.url)), profile, base, output)],
    publicDir: profile === 'fixture' ? 'tests/fixtures/content/public' : 'public',
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '@content': fileURLToPath(generated),
      },
    },
    build: {
      outDir: output,
      emptyOutDir: true,
    },
  }
})

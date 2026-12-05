/// <reference lib="dom" />
/// <reference types="vite/client" />

import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium, type Browser } from '@playwright/test'
import { createServer } from 'vite'
import { buildContent } from './content/build'

const checkout = fileURLToPath(new URL('../', import.meta.url))
const output = new URL('../src/assets/galaxy-fallback.webp', import.meta.url)

await buildContent(checkout, 'fixture', 'generate')
const server = await createServer({
  root: checkout,
  mode: 'fixture',
  server: { host: '127.0.0.1', port: 0 },
})

let browser: Browser | undefined
try {
  await server.listen()
  const base = server.resolvedUrls?.local[0]
  if (!base) throw new Error('Vite did not provide a local URL for galaxy rendering')

  browser = await chromium.launch()
  const page = await browser.newPage()
  const entry = new URL('galaxy-bake.html', base).href
  await page.route(entry, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta charset="utf-8"><title>Galaxy fallback generation</title>',
    }),
  )
  await page.goto(entry)

  const webp = await page.evaluate(async ({ rendererPath, particlesPath }) => {
    const { GalaxyRenderer }: typeof import('../src/background/renderer/webgl') =
      await import(rendererPath)
    const { galaxySeed }: typeof import('../src/background/renderer/particles') =
      await import(particlesPath)

    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true })
    if (!gl) throw new Error('Chromium WebGL2 is required to bake the fallback frame')

    const renderer = new GalaxyRenderer(gl, galaxySeed, 'centered')
    try {
      if (!renderer.resize({ cssWidth: 1080, cssHeight: 750, devicePixelRatio: 1 }, 'medium')) {
        throw new Error('Could not allocate the fallback framebuffer')
      }
      renderer.draw(0, 1)
      if (gl.getError() !== gl.NO_ERROR) throw new Error('Fallback frame did not render cleanly')
      return canvas.toDataURL('image/webp', 0.8)
    } finally {
      renderer.dispose()
    }
  }, {
    rendererPath: new URL('src/background/renderer/webgl.ts', base).href,
    particlesPath: new URL('src/background/renderer/particles.ts', base).href,
  })
  const prefix = 'data:image/webp;base64,'
  if (!webp.startsWith(prefix)) throw new Error('Chromium did not encode a WebP fallback')

  const bytes = Buffer.from(webp.slice(prefix.length), 'base64')
  if (bytes.length > 250 * 1024) throw new Error('The WebP fallback exceeds the 250 KiB budget')

  await writeFile(output, bytes)
  console.info(`Baked the local galaxy fallback at fixed seed and time (${bytes.length} bytes)`)
} finally {
  await browser?.close()
  await server.close()
}

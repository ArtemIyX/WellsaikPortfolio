import { expect, test, type Page } from '@playwright/test'

const galaxySelector = '[data-galaxy-state]'
const workerAsset = '**/assets/galaxy.worker-*.js'

function browserCanTransfer(page: Page) {
  return page.evaluate(() => typeof Worker === 'function' &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === 'function')
}

async function supportsWorkerWebGl(page: Page) {
  if (!await browserCanTransfer(page)) return false

  return page.evaluate(async () => {
    const script = URL.createObjectURL(new Blob([
      'self.onmessage = ({ data }) => { ' +
      '  try { const gl = data.getContext("webgl2"); postMessage(Boolean(gl)); ' +
      '        gl?.getExtension("WEBGL_lose_context")?.loseContext(); } ' +
      '  catch { postMessage(false); } ' +
      '};',
    ], { type: 'text/javascript' }))

    try {
      const worker = new Worker(script)
      try {
        return await new Promise<boolean>((resolve, reject) => {
          const timeout = window.setTimeout(
            () => reject(new Error('Worker WebGL2 capability probe did not respond')), 5000,
          )
          worker.onmessage = ({ data }) => {
            window.clearTimeout(timeout)
            resolve(data === true)
          }
          worker.onerror = () => {
            window.clearTimeout(timeout)
            resolve(false)
          }
          const canvas = document.createElement('canvas').transferControlToOffscreen()
          worker.postMessage(canvas, [canvas])
        })
      } finally {
        worker.terminate()
      }
    } finally {
      URL.revokeObjectURL(script)
    }
  })
}

test('keeps the fixed galaxy available when canvas transfer is unsupported', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen', {
      configurable: true,
      value: undefined,
    })
  })

  await page.goto('./')
  const galaxy = page.locator(galaxySelector)
  await expect(galaxy).toHaveAttribute('data-galaxy-state', 'fallback')
  await expect(galaxy).toHaveAttribute('aria-hidden', 'true')
  await expect(galaxy).toHaveCSS('pointer-events', 'none')
  await expect(galaxy.locator('.fallback')).toBeVisible()
  await expect(galaxy.locator('.fallback')).toHaveCSS('background-image', /galaxy-fallback.*\.webp/)
  await expect(galaxy.locator('canvas')).not.toBeVisible()
  await expect(page.getByRole('button', { name: /^(Pause|Resume) motion$/ })).toHaveCount(0)

  const workspaces = page.getByRole('navigation', { name: 'Workspaces' })
  await workspaces.getByRole('link', { name: 'Career' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Career')
  await expect(galaxy.locator('.fallback')).toBeVisible()
})

test('keeps the fixed image under the canvas until the first frame settles', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen', {
      configurable: true,
      value: undefined,
    })
  })
  await page.goto('./')
  const galaxy = page.locator(galaxySelector)
  const fallback = galaxy.locator('.fallback')
  await expect(galaxy).toHaveClass(/galaxy-prominent/)
  await expect(fallback).toBeVisible()

  const firstFrame = await galaxy.evaluate((element) => {
    const canvas = element.querySelector('canvas')!
    const image = element.querySelector('.fallback')!
    element.classList.add('galaxy-ready')
    const opacity = Number(getComputedStyle(canvas).opacity)
    const visibility = getComputedStyle(image).visibility
    return { opacity, visibility }
  })

  expect(firstFrame.opacity).toBeLessThan(1)
  expect(firstFrame.visibility).toBe('visible')
  await expect(galaxy.locator('canvas')).toHaveCSS('opacity', '1')
  await expect(fallback).toBeHidden()

  await galaxy.evaluate((element) => element.classList.remove('galaxy-ready'))
  await expect(fallback).toBeVisible()
  await expect(galaxy.locator('canvas')).toBeHidden()
})

test('keeps navigation usable during worker startup and after a worker fetch failure', async ({ page }) => {
  let allowFailure: () => void = () => undefined
  const awaitingResponse = new Promise<void>((resolve) => { allowFailure = resolve })
  let attempts = 0

  await page.route(workerAsset, async (route) => {
    attempts++
    await awaitingResponse
    await route.abort()
  })

  try {
    await page.goto('./', { waitUntil: 'domcontentloaded' })
    const galaxy = page.locator(galaxySelector)
    const workspaces = page.getByRole('navigation', { name: 'Workspaces' })
    const canTransfer = await browserCanTransfer(page)
    if (canTransfer) await expect.poll(() => attempts).toBe(1)

    await expect(galaxy.locator('.fallback')).toBeVisible()
    await workspaces.getByRole('link', { name: 'Projects' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Projects')

    allowFailure()
    await expect(galaxy).toHaveAttribute('data-galaxy-state', 'fallback')
    await expect(galaxy.locator('canvas')).not.toBeVisible()
    await expect(page.getByRole('button', { name: /^(Pause|Resume) motion$/ })).toHaveCount(0)
    expect(attempts).toBe(canTransfer ? 1 : 0)
  } finally {
    allowFailure()
  }
})

test('keeps the footer free of motion controls and preserves the galaxy across routes', async ({ page }) => {
  const rendererWorkers: string[] = []
  page.on('worker', (worker) => {
    if (worker.url().includes('galaxy.worker')) rendererWorkers.push(worker.url())
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')

  const galaxy = page.locator(galaxySelector)
  const canvas = galaxy.locator('canvas')
  const motionControl = page.getByRole('button', { name: /^(Pause|Resume) motion$/ })
  const webGl = await supportsWorkerWebGl(page)

  await expect(galaxy).toHaveAttribute('data-galaxy-state', webGl ? 'ready' : 'fallback', { timeout: 8000 })
  await expect(motionControl).toHaveCount(0)

  if (!webGl) {
    await expect(galaxy.locator('.fallback')).toBeVisible()
    test.info().annotations.push({
      type: 'capability',
      description: 'Worker WebGL2 unavailable, static fallback verified',
    })
    return
  }

  await expect(canvas).toBeVisible()
  await expect(galaxy.locator('.fallback')).not.toBeVisible()
  await canvas.evaluate((element) => { element.dataset.persistenceProbe = 'first-renderer' })
  expect(rendererWorkers).toHaveLength(1)

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(motionControl).toHaveCount(0)

  const workspaces = page.getByRole('navigation', { name: 'Workspaces' })
  await workspaces.getByRole('link', { name: 'Projects' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Projects')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(canvas).toHaveAttribute('data-persistence-probe', 'first-renderer')
  await expect(canvas).toBeVisible()
  await expect(galaxy).not.toHaveClass(/galaxy-prominent/)
  await expect(motionControl).toHaveCount(0)
  expect(rendererWorkers).toHaveLength(1)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(motionControl).toHaveCount(0)
  await expect(canvas).toBeVisible()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(motionControl).toHaveCount(0)

  await workspaces.getByRole('link', { name: 'Overview' }).click()
  await expect(galaxy).toHaveClass(/galaxy-prominent/)
  await page.reload()
  await expect(galaxy).toHaveAttribute('data-galaxy-state', 'ready', { timeout: 8000 })
  await expect(motionControl).toHaveCount(0)
})

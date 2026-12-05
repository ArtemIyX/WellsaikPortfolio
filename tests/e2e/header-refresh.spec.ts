import { expect, test } from '@playwright/test'

const headerFont = /(?:sora|source-sans-3)-latin-wght-normal[^/]*\.woff2$/u

for (const width of [360, 1440]) {
  test(`keeps header text and layout stable when fonts arrive late at ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    let releaseFonts!: () => void
    const heldFonts = new Promise<void>((resolve) => { releaseFonts = resolve })
    const requestedFonts = new Set<string>()
    await page.route(headerFont, async (route) => {
      requestedFonts.add(route.request().url())
      await heldFonts
      await route.continue()
    })

    const header = page.getByRole('banner')
    const measure = () => header.evaluate((element) => {
      const bounds = (node: Element | Range) => {
        const { x, y, width, height } = node.getBoundingClientRect()
        return [x, y, width, height]
      }
      const identity = element.querySelector('a')
      const identityText = document.createRange()
      if (identity) identityText.selectNodeContents(identity)

      return [
        bounds(element),
        bounds(identityText),
        ...Array.from(element.querySelectorAll('nav a, button'), bounds),
      ]
    })

    try {
      await page.goto('./', { waitUntil: 'domcontentloaded' })
      await expect(header.getByRole('link', { name: 'Career' })).toBeVisible()
      await expect.poll(() => requestedFonts.size).toBe(2)

      // Span the browser's optional font block so the first painted text uses its fallback.
      await page.waitForTimeout(250)
      const before = await measure()
      releaseFonts()
      await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      })

      expect(await measure()).toEqual(before)
      const career = header.getByRole('link', { name: 'Career' })
      await career.focus()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('heading', { level: 1, name: 'Career' })).toBeVisible()
    } finally {
      releaseFonts()
    }
  })
}

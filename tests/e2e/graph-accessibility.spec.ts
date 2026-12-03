import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// Keep the fitted Graph scan independent of the runner's viewport and trace capture.
test.use({ trace: 'off' })

test('meets serious and critical axe checks in Graph and its matching list', async ({ browser, browserName, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 720 },
    reducedMotion: 'reduce',
  })
  try {
    const page = await context.newPage()
    await page.route('**/assets/galaxy.worker-*.js', (route) => route.abort())
    expect((await page.goto('./projects/?view=graph'))?.status()).toBe(200)
    await page.waitForFunction(() => Array.from(document.querySelectorAll('button'))
      .some((button) => button.textContent.trim() === 'Fit all' && !button.disabled))

    const scanner = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    if (browserName === 'firefox') {
      // Axe can crash Firefox during SVG edge traversal, so check edge names separately.
      scanner.exclude('.vue-flow__edges')
      test.info().annotations.push({ type: 'axe scope', description: 'Firefox SVG edges checked separately' })
    }
    const { violations } = await scanner.analyze()
    expect(violations.filter(({ impact }) => impact === 'critical' || impact === 'serious')
      .map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target }) => target) }))).toEqual([])

    await expect(page.locator('.vue-flow__edges [aria-label="Fixture renderer belongs to category Rendering"]'))
      .toHaveCount(1)
    await expect(page.locator('[data-graph-node-id="category:rendering"] button'))
      .toHaveAccessibleName('Category Rendering 2 projects')
    await expect(page.locator('[data-graph-node-id="project:fixture-renderer"] a'))
      .toHaveAccessibleName(/Fixture renderer/)
    await expect(page.locator('.graph-alternative a[href$="/projects/fixture-renderer/"]'))
      .toHaveAccessibleName('Fixture renderer')
  } finally {
    await context.close()
  }
})

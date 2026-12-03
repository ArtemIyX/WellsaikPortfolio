import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'

const base = '/portfolio-engine/'
const renderer = 'Fixture renderer'
const visualizer = 'Fixture visualizer'
const studio = 'Fixture studio'
const galleryImage = 'Open image: Two rendering stages'

const workspace = (page: Page) => page.getByRole('navigation', { name: 'Workspaces' })
const documents = (page: Page) => page.getByRole('navigation', { name: 'Open documents' })
const shellHeading = (page: Page, name?: string) =>
  page.getByRole('main').getByRole('heading', { level: 1, name, exact: true })
const searchButton = (page: Page) => page.getByRole('button', { name: 'Search projects', exact: true })
const searchDialog = (page: Page) => page.getByRole('dialog', { name: 'Search projects', exact: true })
const graphFit = (page: Page) => page.getByRole('button', { name: 'Fit all', exact: true })

async function open(page: Page, path: string, title: string) {
  const response = await page.goto(base + path)
  expect(response?.status()).toBe(200)
  await expect(shellHeading(page, title)).toBeVisible()
}

async function navigateWorkspace(page: Page, name: string) {
  await workspace(page).getByRole('link', { name, exact: true }).click()
  await expect(shellHeading(page, name)).toBeFocused()
}

async function keyboardActivate(link: Locator) {
  await link.focus()
  await expect(link).toBeFocused()
  await link.press('Enter')
}

async function expectBounded(page: Page) {
  await expect(shellHeading(page)).toHaveCount(1)
  await expect.poll(() => page.getByRole('main').evaluate((main) =>
    main.scrollWidth <= main.clientWidth + 1 &&
    document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
  )).toBe(true)
}

async function expectReachable(control: Locator) {
  await control.scrollIntoViewIfNeeded()
  await expect(control).toBeInViewport()
}

async function auditAccessibility(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect.soft(violations.filter(({ impact }) => impact === 'critical' || impact === 'serious')
    .map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target }) => target) }))).toEqual([])
}

test('reopens a closed active document through Back and restores unique tabs on reload', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, 'projects/', 'Projects')
  const main = page.getByRole('main')
  await keyboardActivate(main.getByRole('link', { name: renderer, exact: true }))
  await expect(shellHeading(page, renderer)).toBeFocused()
  await navigateWorkspace(page, 'Projects')
  await keyboardActivate(main.getByRole('link', { name: visualizer, exact: true }))
  await expect(shellHeading(page, visualizer)).toBeFocused()
  await navigateWorkspace(page, 'Career')
  await keyboardActivate(main.getByRole('link', { name: 'View studio: ' + studio, exact: true }))
  await expect(shellHeading(page, studio)).toBeFocused()

  const tabs = documents(page)
  await expect(tabs.getByRole('link')).toHaveText([renderer, visualizer, studio])
  await keyboardActivate(tabs.getByRole('button', { name: 'Close ' + renderer, exact: true }))
  await expect(tabs.getByRole('link')).toHaveText([visualizer, studio])
  await expect(shellHeading(page, studio)).toBeVisible()

  await keyboardActivate(tabs.getByRole('button', { name: 'Close ' + studio, exact: true }))
  await expect(shellHeading(page, visualizer)).toBeFocused()
  await expect(tabs.getByRole('link')).toHaveText([visualizer])
  await expect(workspace(page).getByRole('link', { name: 'Projects', exact: true })).toHaveAttribute('aria-current', 'page')

  await page.goBack()
  await expect(shellHeading(page, studio)).toBeFocused()
  await expect(tabs.getByRole('link')).toHaveText([visualizer, studio])
  await expect(workspace(page).getByRole('link', { name: 'Career', exact: true })).toHaveAttribute('aria-current', 'page')

  expect((await page.reload())?.status()).toBe(200)
  await expect(shellHeading(page, studio)).toBeFocused()
  await expect(tabs.getByRole('link')).toHaveText([visualizer, studio])
  await keyboardActivate(tabs.getByRole('link', { name: visualizer, exact: true }))
  await expect(shellHeading(page, visualizer)).toBeFocused()
  await expect(tabs.getByRole('link', { name: visualizer, exact: true })).toHaveAttribute('aria-current', 'page')
})

test('keeps in-memory tabs, search and background controls usable when Storage is denied', async ({ page }) => {
  await page.addInitScript(() => {
    const rejectStorage = () => { throw new DOMException('Storage denied', 'SecurityError') }
    Object.defineProperties(Storage.prototype, {
      getItem: { configurable: true, value: rejectStorage },
      setItem: { configurable: true, value: rejectStorage },
    })
  })
  await open(page, 'projects/', 'Projects')
  await keyboardActivate(page.getByRole('main').getByRole('link', { name: renderer, exact: true }))
  await expect(shellHeading(page, renderer)).toBeFocused()

  await searchButton(page).click()
  const dialog = searchDialog(page)
  await dialog.getByRole('searchbox').fill('independently')
  await keyboardActivate(dialog.getByRole('link', { name: 'Fixture case study', exact: true }))
  await expect(shellHeading(page, 'Fixture case study')).toBeFocused()
  const tabs = documents(page).getByRole('link')
  await expect(tabs).toHaveText([renderer, 'Fixture case study'])
  await page.goBack()
  await expect(shellHeading(page, renderer)).toBeFocused()
  await expect(tabs).toHaveText([renderer, 'Fixture case study'])

  const galaxy = page.locator('[data-galaxy-state]')
  await expect(galaxy).toHaveAttribute('data-galaxy-state', /^(ready|fallback)$/)
  const pause = page.getByRole('button', { name: 'Pause motion' })
  if (await pause.isVisible()) await pause.click()
  const usableBackground = page.getByRole('button', { name: 'Resume motion' }).or(galaxy.locator('.fallback:visible'))
  await expect(usableBackground).toBeVisible()
  expect((await page.reload())?.status()).toBe(200)
  await expect(shellHeading(page, renderer)).toBeVisible()
  await expect(tabs).toHaveText([renderer])
})

test('fits intermediate aspect ratios and keeps deep controls reachable with enlarged text', async ({ page, browserName }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const cases = [
    { size: [360, 800], path: 'contacts/', title: 'Contacts', target: () => page.getByRole('link', { name: 'Download CV' }) },
    { size: [430, 932], path: 'links/', title: 'Links', target: () => page.getByRole('main').getByRole('link', { name: 'Community profile fixture' }) },
    { size: [768, 1024], path: 'career/', title: 'Career', target: () => page.getByRole('link', { name: 'View studio: ' + studio, exact: true }) },
    { size: [1280, 720], path: 'projects/?view=explorer', title: 'Projects', target: () => page.getByRole('main').getByRole('link', { name: visualizer, exact: true }) },
    { size: [1600, 1200], path: '', title: 'Fixture Portfolio', target: () => page.getByRole('main').getByRole('link', { name: renderer, exact: true }) },
    { size: [2560, 1080], path: 'projects/?view=graph', title: 'Projects', target: () => graphFit(page) },
    { size: [3840, 1080], path: 'projects/fixture-renderer/', title: renderer, target: () => page.getByRole('button', { name: galleryImage, exact: true }) },
  ] as const

  for (const { size: [width, height], path, title, target } of cases) {
    await test.step(`${width} × ${height} ${title}`, async () => {
      await page.setViewportSize({ width, height })
      await open(page, path, title)
      await expectBounded(page)
      await expectReachable(target())
    })
  }

  for (const [width, height, fontSize, path, title] of [
    [360, 800, '125%', 'projects/?view=explorer', 'Projects'],
    [768, 1024, '150%', 'career/', 'Career'],
    [430, 932, '200%', 'projects/fixture-renderer/', renderer],
  ] as const) {
    await test.step(`${fontSize} root text at ${width} × ${height}`, async () => {
      await page.setViewportSize({ width, height })
      await open(page, path, title)
      await page.evaluate((size) => { document.documentElement.style.fontSize = size }, fontSize)
      await expectBounded(page)
      await expectReachable(searchButton(page))
    })
  }

  if (browserName === 'chromium') {
    await test.info().attach('mixed detail at 200 percent text', { body: await page.screenshot(), contentType: 'image/png' })
  }

  await searchButton(page).click()
  const dialog = searchDialog(page)
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(dialog.getByRole('searchbox')).toBeFocused()
  await expectReachable(dialog.getByRole('button', { name: 'Close', exact: true }))
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(searchButton(page)).toBeFocused()
  await expectBounded(page)
})

test('fits the Graph at sampled pixel densities in separate browser contexts', async ({ browser, baseURL }) => {
  for (const deviceScaleFactor of [1, 2, 3]) {
    const context = await browser.newContext({
      baseURL, deviceScaleFactor, hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
    })
    try {
      const page = await context.newPage()
      await open(page, 'projects/?view=graph', 'Projects')
      await expect(graphFit(page)).toBeEnabled()
      const graph = page.getByRole('region', { name: 'Project graph canvas' })
      await expect(graph.locator('.node-control')).toHaveCount(8)
      await expect.poll(() => graph.evaluate((element) => {
        const area = element.getBoundingClientRect()
        return [...element.querySelectorAll('.node-control')].every((node) => {
          const box = node.getBoundingClientRect()
          return box.width > 0 && box.height > 0 && box.left >= area.left - 2 && box.right <= area.right + 2 &&
            box.top >= area.top - 2 && box.bottom <= area.bottom + 2
        })
      })).toBe(true)
      expect(await page.evaluate(() => window.devicePixelRatio)).toBe(deviceScaleFactor)
      const galaxy = page.locator('[data-galaxy-state]')
      await expect(galaxy).toHaveAttribute('data-galaxy-state', /^(ready|fallback)$/)
      await expect(galaxy.locator('.canvas:visible, .fallback:visible')).toHaveCount(1)
      await expectBounded(page)
    } finally {
      await context.close()
    }
  }
})

test('meets serious and critical axe checks in workspaces, documents and modal states', async ({ page }) => {
  test.setTimeout(60_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/assets/galaxy.worker-*.js', (route) => route.abort())
  const main = page.getByRole('main')
  await test.step('Career', async () => {
    await open(page, 'career/', 'Career')
    await expect(main.getByRole('heading', { name: 'Employment timeline' })).toBeVisible()
    await auditAccessibility(page)
  })
  await test.step('Showcase', async () => {
    await navigateWorkspace(page, 'Projects')
    await expect(main.getByRole('heading', { name: 'Featured projects', exact: true })).toBeVisible()
    await auditAccessibility(page)
  })

  const modes = main.getByRole('navigation', { name: 'Project views' })
  await test.step('Explorer with expanded filters', async () => {
    await modes.getByRole('link', { name: 'Explorer', exact: true }).click()
    await main.locator('summary').filter({ hasText: /^Filters\b/ }).click()
    await expect(main.getByRole('group', { name: 'Categories' })).toBeVisible()
    await auditAccessibility(page)
  })
  await test.step('Custom project presentation', async () => {
    await open(page, 'projects/fixture-visualizer/', visualizer)
    await expect(main.getByRole('heading', { name: 'Visualization fixture' })).toBeVisible()
    await auditAccessibility(page)
  })
  await test.step('Mixed project presentation and Gallery modal', async () => {
    await open(page, 'projects/fixture-renderer/', renderer)
    const trigger = main.getByRole('button', { name: galleryImage, exact: true })
    await expect(trigger).toBeVisible()
    await auditAccessibility(page)
    await keyboardActivate(trigger)
    const gallery = page.getByRole('dialog', { name: 'Pass gallery', exact: true })
    await expect(gallery.getByRole('img', { name: 'Two rendering stages' })).toBeVisible()
    await expect.poll(() => gallery.evaluate((element) => element.contains(document.activeElement))).toBe(true)
    await auditAccessibility(page)
    await page.keyboard.press('Escape')
    await expect(gallery).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })
  await test.step('Search modal with results', async () => {
    const trigger = searchButton(page)
    await keyboardActivate(trigger)
    const dialog = searchDialog(page)
    const input = dialog.getByRole('searchbox')
    await expect(input).toBeFocused()
    await input.fill('independently')
    await expect(dialog.getByRole('link', { name: 'Fixture case study', exact: true })).toBeVisible()
    await auditAccessibility(page)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })
})
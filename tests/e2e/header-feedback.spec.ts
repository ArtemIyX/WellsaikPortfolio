import { expect, test, type Locator, type Page } from '@playwright/test'

const projectsChunk = /\/assets\/ProjectsPage-[\w-]+\.js(?:\?|$)/
const workspaces = (page: Page) => page.getByRole('navigation', { name: 'Workspaces' })
const workspace = (page: Page, name: string) => workspaces(page).getByRole('link', { name, exact: true })
const wordmark = (page: Page) => page.getByRole('banner').getByRole('link', { name: 'Fixture Portfolio', exact: true })

async function openOverview(page: Page) {
  await page.goto('./')
  await expect(workspace(page, 'Overview')).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('.shell')).not.toHaveAttribute('data-opening', 'true')
  await page.evaluate(() => document.fonts.ready)
}

function chromeBounds(page: Page) {
  return page.getByRole('banner').evaluate((header) => {
    const geometry = (element: Element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { x, y, width, height }
    }
    return [geometry(header), ...Array.from(header.querySelectorAll('a'), geometry)]
  })
}

async function pressWithoutFollowing(page: Page, link: Locator) {
  await link.evaluate((element) => {
    element.addEventListener('click', (event) => event.preventDefault(), { once: true, capture: true })
  })
  const background = await link.evaluate((element) => getComputedStyle(element).backgroundColor)
  await page.mouse.down()
  try {
    await expect(link).toHaveAttribute('data-pressed', 'true')
    await expect(link).not.toHaveCSS('translate', 'none')
    await expect(link).not.toHaveCSS('background-color', background)
  } finally {
    await page.mouse.up()
  }
  await expect(link).not.toHaveAttribute('data-pressed', 'true')
  await expect(link).toHaveCSS('translate', 'none')
}

test('hovers and presses header links with stable spacing and a home wordmark', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await openOverview(page)
  const projects = workspace(page, 'Projects')
  const resting = await chromeBounds(page)
  const original = await projects.evaluate((element) => {
    const style = getComputedStyle(element)
    return { color: style.color, background: style.backgroundColor }
  })
  await projects.hover()
  await expect(projects).not.toHaveCSS('color', original.color)
  await expect(projects).not.toHaveCSS('background-color', original.background)
  await expect(projects).toHaveCSS('translate', 'none')
  await expect(projects).toHaveCSS('text-decoration-line', 'none')
  await expect(projects.locator('.workspace-label')).toHaveCSS('text-decoration-line', 'none')
  expect(await chromeBounds(page)).toEqual(resting)

  await pressWithoutFollowing(page, projects)
  expect(await chromeBounds(page)).toEqual(resting)
  await projects.click()
  await expect(projects).toHaveAttribute('aria-current', 'page')
  await expect(projects).toHaveCSS('translate', 'none')
  expect(await chromeBounds(page)).toEqual(resting)

  const home = wordmark(page)
  const homeColor = await home.evaluate((element) => getComputedStyle(element).color)
  await home.hover()
  await expect(home).not.toHaveCSS('color', homeColor)
  await pressWithoutFollowing(page, home)
  await home.click()
  await expect(workspace(page, 'Overview')).toHaveAttribute('aria-current', 'page')
  await expect(home).toHaveCSS('translate', 'none')
  expect(await chromeBounds(page)).toEqual(resting)
})

for (const width of [1440, 320]) {
  test(`marks the current page with text color while preserving spacing at width ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openOverview(page)
    const overview = workspace(page, 'Overview')
    const contacts = workspace(page, 'Contacts')
    const activeColor = await overview.evaluate((element) => getComputedStyle(element).color)
    const inactiveColor = await contacts.evaluate((element) => getComputedStyle(element).color)
    expect(activeColor).not.toBe(inactiveColor)
    const before = await chromeBounds(page)

    await contacts.click()
    await page.getByRole('main').getByRole('heading', { name: 'Fixture Portfolio', level: 1 }).hover()
    await expect(contacts).toHaveAttribute('aria-current', 'page')
    await expect(overview).not.toHaveAttribute('aria-current', 'page')
    await expect(contacts).toHaveCSS('color', activeColor)
    await expect(contacts).toHaveCSS('text-decoration-line', 'none')
    await expect(overview).toHaveCSS('color', inactiveColor)
    await expect(contacts).toHaveCSS('translate', 'none')
    expect(await chromeBounds(page)).toEqual(before)
  })
}

test('preserves keyboard focus and color feedback without press movement in reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openOverview(page)
  const projects = workspace(page, 'Projects')
  await page.keyboard.press('Tab')
  await projects.focus()
  await expect(projects).toHaveCSS('outline-style', 'solid')
  expect(await projects.evaluate((element) => element.matches(':focus-visible'))).toBe(true)

  await projects.hover()
  const background = await projects.evaluate((element) => getComputedStyle(element).backgroundColor)
  await projects.evaluate((element) => {
    element.addEventListener('click', (event) => event.preventDefault(), { once: true, capture: true })
  })
  await page.mouse.down()
  try {
    await expect(projects).toHaveAttribute('data-pressed', 'true')
    await expect(projects).toHaveCSS('translate', 'none')
    await expect(projects).not.toHaveCSS('background-color', background)
  } finally {
    await page.mouse.up()
  }
  await projects.press('Enter')
  await expect(projects).toHaveAttribute('aria-current', 'page')
})

test('keeps the active page marked until a slow header destination arrives', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route(projectsChunk, async (route) => {
    await gate
    await route.continue()
  })

  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const time = new Date('2026-03-01T10:00:00Z')
    await page.clock.install({ time })
    await page.clock.pauseAt(new Date(time.getTime() + 1_000))
    await openOverview(page)
    const overview = workspace(page, 'Overview')
    const projects = workspace(page, 'Projects')
    const bounds = await chromeBounds(page)
    const request = page.waitForRequest(projectsChunk)
    await projects.click()
    await request
    await page.clock.runFor(75)
    await expect(projects).not.toHaveAttribute('aria-busy', 'true')
    await page.clock.runFor(175)
    await expect(projects).toHaveAttribute('aria-busy', 'true')
    await page.mouse.move(0, 0)
    await expect(projects).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await expect(overview).toHaveAttribute('aria-current', 'page')
    await expect(projects).not.toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('main').getByRole('heading', { name: 'Fixture Portfolio', level: 1 })).toBeVisible()
    expect(await chromeBounds(page)).toEqual(bounds)

    release()
    await expect(projects).toHaveAttribute('aria-current', 'page')
    await expect(projects).not.toHaveAttribute('aria-busy', 'true')
    expect(await chromeBounds(page)).toEqual(bounds)
  } finally {
    release()
  }
})

test.describe('header touch feedback', () => {
  test.use({ hasTouch: true })

  test('shows a press tint and clears it when a touch is cancelled', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'Holding touch contact uses Chromium input events.')
    await openOverview(page)
    const link = workspace(page, 'Projects')
    const rect = await link.boundingBox()
    expect(rect).not.toBeNull()
    if (!rect) return
    const background = await link.evaluate((element) => getComputedStyle(element).backgroundColor)
    const input = await context.newCDPSession(page)
    try {
      await input.send('Input.dispatchTouchEvent', {
        type: 'touchStart', touchPoints: [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }],
      })
      await expect(link).toHaveAttribute('data-pressed', 'true')
      await expect(link).not.toHaveCSS('background-color', background)
    } finally {
      await input.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
      await input.detach()
    }
    await expect(link).not.toHaveAttribute('data-pressed', 'true')
    await expect(link).toHaveCSS('background-color', background)
    await expect(workspace(page, 'Overview')).toHaveAttribute('aria-current', 'page')
  })
})

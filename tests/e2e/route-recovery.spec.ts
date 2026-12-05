import { expect, test, type Page } from '@playwright/test'

const overviewChunk = /\/assets\/OverviewPage-[\w-]+\.js(?:\?|$)/
const linksChunk = /\/assets\/LinksPage-[\w-]+\.js(?:\?|$)/
const projectChunk = /\/assets\/ProjectDetailPage-[\w-]+\.js(?:\?|$)/
const projectPath = '/portfolio-engine/projects/fixture-toolkit/'

function workspace(page: Page) {
  return page.getByRole('main')
}

function loading(page: Page) {
  return workspace(page).getByText('Loading workspace', { exact: true })
}

function targetHeading(page: Page) {
  return workspace(page).getByRole('heading', { name: 'Fixture toolkit', level: 1 })
}

function errorHeading(page: Page) {
  return workspace(page).getByRole('heading', { name: 'Page unavailable', level: 1 })
}

async function startFromExplorer(page: Page) {
  await page.goto('./projects/?view=explorer')
  await expect(workspace(page).getByRole('heading', { name: 'Projects', level: 1 })).toBeVisible()
  return workspace(page).getByRole('link', { name: 'Fixture toolkit', exact: true })
}

test('keeps the active panel visible while a quick first switch loads', async ({ page }) => {
  let requested = false
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route(linksChunk, async (route) => {
    requested = true
    await gate
    await route.continue()
  })

  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const time = new Date('2026-03-01T10:00:00Z')
    await page.clock.install({ time })
    await page.clock.pauseAt(new Date(time.getTime() + 1_000))
    await page.goto('./')
    const active = workspace(page).getByRole('heading', { name: 'Fixture Portfolio', level: 1 })
    await expect(active).toBeVisible()
    expect(requested).toBe(false)
    await page.getByRole('link', { name: 'Links', exact: true }).evaluate((link: HTMLAnchorElement) => link.click())
    await expect.poll(() => requested).toBe(true)
    await page.clock.runFor(75)
    await expect(active).toBeVisible()
    await expect(loading(page)).toHaveCount(0)

    release()
    await expect(workspace(page).getByRole('heading', { name: 'Around the web', level: 1 })).toBeVisible()
    await page.clock.runFor(250)
    await expect(loading(page)).toHaveCount(0)
  } finally {
    release()
  }
})

test('starts an Overview refresh with the Overview galaxy exposure', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route(overviewChunk, async (route) => {
    await gate
    await route.continue()
  })

  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const time = new Date('2026-03-01T10:00:00Z')
    await page.clock.install({ time })
    await page.clock.pauseAt(new Date(time.getTime() + 1_000))
    await page.goto('./', { waitUntil: 'domcontentloaded' })
    const galaxy = page.locator('[data-galaxy-state]')
    await expect(galaxy).toHaveClass(/\bgalaxy-prominent\b/)
    await expect(loading(page)).toHaveCount(0)
    await page.clock.runFor(250)
    await expect(loading(page)).toBeAttached()

    release()
    await expect(workspace(page).getByRole('heading', { name: 'Fixture Portfolio', level: 1 })).toBeVisible()
    await expect(galaxy).toHaveClass(/\bgalaxy-prominent\b/)
  } finally {
    release()
  }
})

test('times out a held route chunk and retries the actual in-flight download', async ({ page }) => {
  let requested = false
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route(projectChunk, async (route) => {
    requested = true
    await gate
    await route.continue()
  })

  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.clock.install()
    const project = await startFromExplorer(page)
    expect(requested).toBe(false)
    const outgoing = workspace(page).locator('h1').filter({ hasText: /^Projects$/ })
    await project.click()
    await expect.poll(() => requested).toBe(true)
    await expect(loading(page)).toBeAttached()
    await expect(outgoing).toBeAttached()
    await expect(outgoing).toBeHidden()
    await expect(targetHeading(page)).toHaveCount(0)

    await page.clock.fastForward(12_001)
    await expect(loading(page)).toHaveCount(0)
    await expect(errorHeading(page)).toBeFocused()
    await expect(page.getByRole('navigation', { name: 'Workspaces' })).toBeVisible()

    await workspace(page).getByRole('button', { name: 'Retry', exact: true }).click()
    await expect(loading(page)).toBeAttached()
    release()
    await expect(targetHeading(page)).toBeFocused()
    await expect(workspace(page).getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(errorHeading(page)).toHaveCount(0)
  } finally {
    release()
  }
})

test('returns to the current workspace after a different route chunk fails', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  const overview = workspace(page).getByRole('heading', { name: 'Fixture Portfolio', level: 1 })
  await expect(overview).toBeVisible()
  const address = page.url()
  const entry = await page.evaluate(() => ({
    length: window.history.length,
    key: window.history.state.portfolioEntry,
  }))

  await page.route(linksChunk, (route) => route.abort())
  await page.getByRole('link', { name: 'Links', exact: true }).click()
  await expect(errorHeading(page)).toBeFocused()
  await page.getByRole('link', { name: 'Overview', exact: true }).click()

  await expect(overview).toBeFocused()
  await expect(errorHeading(page)).toHaveCount(0)
  await expect(page).toHaveURL(address)
  expect(await page.evaluate(() => ({
    length: window.history.length,
    key: window.history.state.portfolioEntry,
  }))).toEqual(entry)
})

test('reopens the intended route after an import failure survives an in-app retry', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const project = await startFromExplorer(page)
  let attempts = 0
  let documentRequests = 0
  page.on('request', (request) => { if (request.isNavigationRequest()) documentRequests += 1 })
  await page.route(projectChunk, async (route) => {
    attempts += 1
    await route.abort()
  })

  await project.click()
  await expect(errorHeading(page)).toBeFocused()
  expect(attempts).toBeGreaterThan(0)
  await expect(page).toHaveURL(/\/projects\/\?layout=list$/)
  await workspace(page).getByRole('button', { name: 'Retry', exact: true }).click()
  const reopen = workspace(page).getByRole('link', { name: 'Reopen page', exact: true })
  await expect(reopen).toHaveAttribute('href', projectPath)
  expect(documentRequests).toBe(0)

  await page.unroute(projectChunk)
  const [response] = await Promise.all([
    page.waitForResponse((response) =>
      response.request().isNavigationRequest() && new URL(response.url()).pathname === projectPath,
    ),
    reopen.click(),
  ])
  expect(response.status()).toBe(200)
  await expect(targetHeading(page)).toBeFocused()
  expect(documentRequests).toBe(1)
})

test('reloads a failed fresh static entry with its original query and fragment', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route(projectChunk, (route) => route.abort())
  const response = await page.goto('./projects/fixture-toolkit/?from=review#details')
  expect(response?.status()).toBe(200)
  await expect(errorHeading(page)).toBeFocused()
  const reopen = workspace(page).getByRole('link', { name: 'Reopen page', exact: true })
  await expect(reopen).toHaveAttribute('href', projectPath + '?from=review#details')

  await page.unroute(projectChunk)
  const [reloaded] = await Promise.all([
    page.waitForResponse((result) =>
      result.request().isNavigationRequest() && new URL(result.url()).pathname === projectPath,
    ),
    reopen.click(),
  ])
  expect(reloaded.status()).toBe(200)
  await expect(page).toHaveURL(/\/projects\/fixture-toolkit\/\?from=review#details$/)
  await expect(targetHeading(page)).toBeFocused()
})
import { expect, test, type Locator, type Page } from '@playwright/test'

const base = '/portfolio-engine/'
const bodyQuery = 'independently'
const studyTitle = 'Fixture case study'
const indexChunk = '**/assets/searchIndex-*.js'
const searchAsset = /\/assets\/(?:searchIndex|search-documents|MiniSearch|minisearch)-[^/]+\.js$/

async function openSite(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 1 })).toBeVisible()
  return main
}

const trigger = (page: Page) => page.getByRole('button', { name: 'Search projects', exact: true })
const searchDialog = (page: Page) => page.getByRole('dialog', { name: 'Search projects', exact: true })
const dialogInput = (dialog: Locator) => dialog.getByRole('searchbox', { name: 'Project title, topic or technology' })
const workspaces = (page: Page) => page.getByRole('navigation', { name: 'Workspaces' })
const mode = (main: Locator, name: string) =>
  main.getByRole('navigation', { name: 'Project views' }).getByRole('link', { name, exact: true })
const rows = (main: Locator) => main.locator('a[data-focus-key^="project:"]')
const graphList = (main: Locator) => main.getByRole('region', { name: 'Matching projects', exact: true })

async function expectTabWrap(page: Page, dialog: Locator, last: Locator) {
  const close = dialog.getByRole('button', { name: 'Close', exact: true })
  await last.focus()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(last).toBeFocused()
}

async function graphCamera(main: Locator) {
  return main.getByRole('region', { name: 'Project graph canvas' }).locator('.vue-flow__viewport').evaluate((element) => {
    const { a, e, f } = new DOMMatrixReadOnly(getComputedStyle(element).transform)
    return { zoom: a, x: e, y: f }
  })
}

test('opens from Overview and Links, contains keyboard focus and opens a ranked result', async ({ page }) => {
  const main = await openSite(page)
  const dialog = searchDialog(page)
  const input = dialogInput(dialog)
  await trigger(page).click()
  await expect(input).toBeFocused()
  await expect(dialog.getByRole('link', { name: 'Fixture renderer', exact: true })).toBeVisible()
  for (let index = 0; index < 8; index += 1) {
    await page.keyboard.press('Tab')
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger(page)).toBeFocused()

  await workspaces(page).getByRole('link', { name: 'Links', exact: true }).click()
  const linksHeading = main.getByRole('heading', { name: 'Links', exact: true, level: 1 })
  await expect(linksHeading).toBeFocused()
  await page.keyboard.press('Control+K')
  await expect(input).toBeFocused()
  await input.fill('C++')
  await expect(dialog.getByText('2 projects found', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'Fixture renderer', exact: true })).toHaveAttribute(
    'href', base + 'projects/fixture-renderer/',
  )
  await expectTabWrap(page, dialog, dialog.getByRole('link', { name: 'View all results', exact: true }))
  const firstResult = dialog.getByRole('link', { name: /^Fixture / }).first()
  const topResult = await firstResult.getAttribute('aria-label') ?? await firstResult.innerText()
  await input.press('ArrowDown')
  await input.press('Enter')
  await expect(main.getByRole('heading', { name: topResult, exact: true, level: 1 })).toBeFocused()
  await expect(dialog).toHaveCount(0)
  await page.goBack()
  await expect(linksHeading).toBeFocused()
})

test('applies category scope and carries a body-only search through every Projects mode', async ({ page }) => {
  const main = await openSite(page)
  await trigger(page).click()
  const dialog = searchDialog(page)
  const input = dialogInput(dialog)
  const category = dialog.getByRole('combobox', { name: 'Category', exact: true })
  await input.fill(bodyQuery)
  await expect(dialog.getByText('1 project found', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('link', { name: studyTitle, exact: true })).toBeVisible()
  await category.selectOption({ label: 'Rendering' })
  await expect(dialog.getByText('No projects match your search.', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('link', { name: studyTitle, exact: true })).toHaveCount(0)
  await category.selectOption({ label: 'Tools' })
  const browse = dialog.getByRole('link', { name: 'View all results', exact: true })
  const href = new URL(await browse.getAttribute('href') ?? '/', page.url())
  expect(href.pathname).toBe(base + 'projects/')
  expect(href.searchParams.get('view')).toBe('explorer')
  expect(href.searchParams.get('category')).toBe('tools')
  expect(href.searchParams.get('q')).toBe(bodyQuery)
  await browse.click()
  await expect(main.getByRole('heading', { name: 'Projects', level: 1 })).toBeFocused()
  await expect(rows(main)).toHaveText([studyTitle])

  await mode(main, 'Showcase').click()
  await expect(rows(main)).toHaveText([studyTitle])
  await expect(main.getByRole('heading', { name: 'More matching projects' })).toBeVisible()
  await mode(main, 'Graph').click()
  const chart = main.getByRole('region', { name: 'Project graph canvas' })
  await expect(chart.getByRole('link', { name: studyTitle, exact: true })).toBeAttached()
  await expect(graphList(main).locator('li a')).toHaveText([studyTitle])
  const zoomIn = main.getByRole('button', { name: 'Zoom in', exact: true })
  await expect(zoomIn).toBeEnabled()
  const fitted = await graphCamera(main)
  await zoomIn.click()
  await expect.poll(async () => (await graphCamera(main)).zoom).toBeGreaterThan(fitted.zoom)
  const saved = await graphCamera(main)
  const origin = graphList(main).getByRole('link', { name: studyTitle, exact: true })
  await origin.click()
  const heading = main.getByRole('heading', { name: studyTitle, exact: true, level: 1 })
  await expect(heading).toBeFocused()
  await page.goBack()
  await expect(origin).toBeFocused()
  await expect.poll(() => graphCamera(main)).toEqual(saved)
  await origin.click()
  await expect(heading).toBeFocused()
  await main.getByRole('link', { name: 'Back to projects' }).click()
  await expect(origin).toBeFocused()
  await expect.poll(() => graphCamera(main)).toEqual(saved)
  expect(new URL(page.url()).searchParams.get('q')).toBe(bodyQuery)

  const projectsInput = main.getByRole('searchbox', { name: 'Search projects', exact: true })
  await projectsInput.fill('Ｃ＋＋')
  await expect(graphList(main).locator('li a')).toHaveText(['Fixture toolkit'])
  await expect.poll(() => graphCamera(main)).toEqual(saved)
  await mode(main, 'Explorer').click()
  await expect(rows(main)).toHaveText(['Fixture toolkit'])
  await mode(main, 'Showcase').click()
  await expect(rows(main)).toHaveText(['Fixture toolkit'])
  expect(new URL(page.url()).searchParams.get('q')).toBe('Ｃ＋＋')
})

test('defers the index and corpus, then settles only the latest Projects query', async ({ page }) => {
  const assets: string[] = []
  const external: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.origin !== 'http://127.0.0.1:4179') external.push(request.url())
    if (searchAsset.test(url.pathname)) assets.push(url.pathname)
  })
  let indexStarted = false
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route(indexChunk, async (route) => {
    indexStarted = true
    await gate
    await route.continue()
  })

  try {
    const main = await openSite(page)
    await trigger(page).click()
    const dialog = searchDialog(page)
    await expect(dialogInput(dialog)).toBeFocused()
    expect(assets).toEqual([])
    await page.keyboard.press('Escape')
    await workspaces(page).getByRole('link', { name: 'Projects', exact: true }).click()
    await expect(main.getByRole('heading', { name: 'Projects', exact: true, level: 1 })).toBeFocused()
    const input = main.getByRole('searchbox', { name: 'Search projects', exact: true })
    await input.focus()
    await input.press('Control+K')
    await expect(dialog).toHaveCount(0)
    await input.fill('Rendering')
    await expect.poll(() => indexStarted).toBe(true)
    await expect(main.getByText('Loading project results', { exact: true })).toBeAttached()
    await expect(rows(main)).toHaveCount(0)
    await expect(main.locator('.project-count')).toHaveCount(0)
    await input.fill(bodyQuery)
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(bodyQuery)
    release()
    await expect(rows(main)).toHaveText([studyTitle])
    await expect(main.getByText('1 matching project', { exact: true })).toBeVisible()
    expect(assets.some((asset) => asset.includes('searchIndex-'))).toBe(true)
    expect(assets.some((asset) => asset.includes('search-documents-'))).toBe(true)
    expect(external).toEqual([])
  } finally {
    release()
  }
})

test('reports an actual index load failure and recovers after a deliberate reload', async ({ page }) => {
  let indexStarted = false
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route(indexChunk, async (route) => {
    indexStarted = true
    await gate
    await route.abort()
  })
  try {
    await openSite(page)
    await trigger(page).click()
    const dialog = searchDialog(page)
    const input = dialogInput(dialog)
    await input.fill(bodyQuery)
    await expect.poll(() => indexStarted).toBe(true)
    await expect(dialog.getByText('Loading search results', { exact: true })).toBeAttached()
    release()
    const error = dialog.getByRole('alert')
    await expect(error).toHaveText('Search unavailable')
    await dialog.getByRole('button', { name: 'Retry', exact: true }).click()
    await expect(error).toHaveText('Search unavailable')

    await page.unroute(indexChunk)
    await Promise.all([
      page.waitForEvent('domcontentloaded'),
      dialog.getByRole('button', { name: 'Reload page', exact: true }).click(),
    ])
    await trigger(page).click()
    await input.fill(bodyQuery)
    await expect(dialog.getByRole('link', { name: studyTitle, exact: true })).toBeVisible()
  } finally {
    release()
  }
})

test.describe('search on a narrow touch-capable viewport', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('opens from Contacts, clears an empty result and follows a real project link', async ({ page }) => {
    const main = await openSite(page)
    await workspaces(page).getByRole('link', { name: 'Contacts', exact: true }).tap()
    await expect(main.getByRole('heading', { name: 'Contacts', exact: true, level: 1 })).toBeFocused()
    await trigger(page).tap()
    const dialog = searchDialog(page)
    const input = dialogInput(dialog)
    await expect(input).toBeFocused()
    await input.fill('zzunpublishedzz')
    await expect(dialog.getByText('No projects match your search.', { exact: true })).toBeVisible()
    const clear = dialog.getByRole('button', { name: 'Clear search', exact: true })
    await expectTabWrap(page, dialog, clear)
    await clear.tap()
    await expect(input).toHaveValue('')
    await expect(input).toBeFocused()
    await dialog.getByRole('link', { name: 'Fixture renderer', exact: true }).tap()
    await expect(main.getByRole('heading', { name: 'Fixture renderer', exact: true, level: 1 })).toBeFocused()
    await page.goBack()
    await expect(main.getByRole('heading', { name: 'Contacts', exact: true, level: 1 })).toBeFocused()
  })
})

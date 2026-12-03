import { expect, test, type Locator, type Page } from '@playwright/test'

const base = '/portfolio-engine/'
const allIds = ['fixture-renderer', 'fixture-visualizer', 'fixture-case-study', 'fixture-toolkit']
const alphaIds = ['fixture-case-study', 'fixture-renderer', 'fixture-toolkit', 'fixture-visualizer']

async function openProjects(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await page.getByRole('navigation', { name: 'Workspaces' }).getByRole('link', { name: 'Projects' }).click()
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Projects', level: 1 })).toBeFocused()
  return main
}

function projectViews(main: Locator) {
  return main.getByRole('navigation', { name: 'Project views' })
}

function filterToggle(main: Locator) {
  return main.locator('summary').filter({ hasText: /^Filters\b/ })
}

function filtersAreOpen(main: Locator) {
  return filterToggle(main).evaluate((element) =>
    element.parentElement instanceof HTMLDetailsElement && element.parentElement.open,
  )
}

async function setFiltersOpen(main: Locator, open: boolean) {
  if (await filtersAreOpen(main) !== open) await filterToggle(main).click()
}

const results = (scope: Locator) => scope.locator('a[data-focus-key^="project:"]')

async function projectIds(scope: Locator) {
  return results(scope).evaluateAll((anchors) => anchors.map((anchor) =>
    anchor.getAttribute('data-focus-key')?.slice('project:'.length),
  ))
}

async function expectProjects(scope: Locator, ids: readonly string[]) {
  await expect.poll(() => projectIds(scope)).toEqual(ids)
}

function searchState(page: Page) {
  const url = new URL(page.url())
  return {
    path: url.pathname,
    view: url.searchParams.get('view') ?? 'showcase',
    categories: url.searchParams.getAll('category'),
    technologies: url.searchParams.getAll('tech'),
    sort: url.searchParams.get('sort') ?? 'featured',
    query: url.searchParams.get('q') ?? '',
  }
}

async function verticalScroll(main: Locator) {
  return main.evaluate((element) => {
    const overflow = getComputedStyle(element).overflowY
    return Math.round(/^(auto|scroll|overlay)$/.test(overflow) ? element.scrollTop : window.scrollY)
  })
}

test('keeps authored Showcase rank, combines OR and AND filters, and matches Explorer', async ({ page }) => {
  const main = await openProjects(page)
  const views = projectViews(main)
  await expect(views.getByRole('link', { name: 'Showcase' })).toHaveAttribute('aria-current', 'page')
  await expectProjects(main, allIds.slice(0, 2))

  await setFiltersOpen(main, true)
  await expect(main.getByRole('group', { name: 'Statuses' })).toHaveCount(0)
  const tools = main.getByRole('checkbox', { name: 'Tools', exact: true })
  const rendering = main.getByRole('checkbox', { name: 'Rendering', exact: true })
  const cpp = main.getByRole('checkbox', { name: 'C++', exact: true })
  const webgl = main.getByRole('checkbox', { name: 'WebGL 2', exact: true })

  await tools.check()
  await expect(main.getByRole('heading', { name: 'More matching projects' })).toBeVisible()
  await expectProjects(main, ['fixture-visualizer', 'fixture-case-study', 'fixture-toolkit'])
  await rendering.check()
  await expectProjects(main, allIds)

  await cpp.check()
  await expectProjects(main, ['fixture-renderer', 'fixture-toolkit'])
  await webgl.check()
  await expectProjects(main, ['fixture-renderer', 'fixture-visualizer', 'fixture-toolkit'])
  await expect(main.getByText('3 matching projects', { exact: true })).toBeVisible()

  const explorer = views.getByRole('link', { name: 'Explorer' })
  const explorerHref = new URL(await explorer.getAttribute('href') ?? '/', page.url())
  expect(explorerHref.pathname).toBe(base + 'projects/')
  expect(explorerHref.searchParams.get('view')).toBe('explorer')
  expect(explorerHref.searchParams.getAll('category')).toEqual(['rendering', 'tools'])
  expect(explorerHref.searchParams.getAll('tech')).toEqual(['cpp', 'webgl'])
  await explorer.click()
  await expect(explorer).toHaveAttribute('aria-current', 'page')
  await expectProjects(main, ['fixture-renderer', 'fixture-visualizer', 'fixture-toolkit'])

  await main.getByRole('button', { name: 'Remove Rendering' }).click()
  await expectProjects(main, ['fixture-visualizer', 'fixture-toolkit'])
  await expect.poll(() => searchState(page)).toMatchObject({
    path: base + 'projects/', view: 'explorer', categories: ['tools'], technologies: ['cpp', 'webgl'],
  })

  await views.getByRole('link', { name: 'Showcase' }).click()
  await expectProjects(main, ['fixture-visualizer', 'fixture-toolkit'])
  await expect.poll(() => searchState(page)).toMatchObject({
    view: 'showcase', categories: ['tools'], technologies: ['cpp', 'webgl'],
  })
})

test('applies sort and punctuation-aware search and clears filters without leaving Explorer', async ({ page }) => {
  const main = await openProjects(page)
  await projectViews(main).getByRole('link', { name: 'Explorer' }).click()
  await expectProjects(main, allIds)

  const sort = main.getByRole('combobox', { name: 'Sort projects' })
  await sort.selectOption('title-asc')
  await expectProjects(main, alphaIds)
  await expect.poll(() => searchState(page)).toMatchObject({ sort: 'title-asc' })

  const search = main.getByRole('searchbox', { name: 'Search projects' })
  await search.fill('Ｃ＋＋')
  await expectProjects(main, ['fixture-renderer', 'fixture-toolkit'])
  await expect.poll(() => searchState(page)).toMatchObject({ query: 'Ｃ＋＋' })

  await search.fill('C#')
  await expect(results(main)).toHaveCount(0)
  await expect(main.getByText('0 matching projects', { exact: true })).toBeVisible()
  await expect.poll(() => searchState(page)).toMatchObject({ query: 'C#' })

  await main.getByRole('button', { name: 'Clear filters' }).click()
  await expectProjects(main, alphaIds)
  await expect(search).toHaveValue('')
  await expect.poll(() => searchState(page)).toMatchObject({ view: 'explorer', query: '', sort: 'title-asc' })

  await sort.selectOption('recent')
  await expectProjects(main, alphaIds)
  await expect.poll(() => searchState(page)).toMatchObject({ sort: 'recent' })
})

test('commits typed search with a simultaneous filter and does not replay its debounce after Back', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-01T10:00:00Z') })
  const main = await openProjects(page)
  await projectViews(main).getByRole('link', { name: 'Explorer' }).click()
  await setFiltersOpen(main, true)
  const search = main.getByRole('searchbox', { name: 'Search projects' })
  const webgl = main.getByRole('checkbox', { name: 'WebGL 2', exact: true })

  await page.clock.pauseAt(new Date('2026-03-01T10:10:00Z'))
  try {
    await search.fill('C++')
    expect(searchState(page).query).toBe('')
    await webgl.focus()
    await expect(webgl).toBeFocused()
    await page.keyboard.press('Space')
    await expect.poll(() => searchState(page)).toMatchObject({
      view: 'explorer', query: 'C++', technologies: ['webgl'],
    })
    await expectProjects(main, ['fixture-renderer'])

    await page.goBack()
    await expect.poll(() => searchState(page)).toMatchObject({ view: 'explorer', query: '', technologies: [] })
    await page.clock.runFor(250)
    await expect(search).toHaveValue('')
    await expectProjects(main, allIds)
    expect(searchState(page).query).toBe('')
  } finally {
    await page.clock.resume()
  }
})

test('restores a filtered and sorted Explorer, scroll and focus on native and explicit return', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 568 })
  const main = await openProjects(page)
  await projectViews(main).getByRole('link', { name: 'Explorer' }).click()
  await setFiltersOpen(main, true)
  await main.getByRole('checkbox', { name: 'Tools', exact: true }).check()
  await main.getByRole('checkbox', { name: 'Rendering', exact: true }).check()
  await main.getByRole('checkbox', { name: 'C++', exact: true }).check()
  await main.getByRole('checkbox', { name: 'WebGL 2', exact: true }).check()
  await main.getByRole('combobox', { name: 'Sort projects' }).selectOption('title-asc')
  await expectProjects(main, ['fixture-renderer', 'fixture-toolkit', 'fixture-visualizer'])

  const project = main.getByRole('link', { name: 'Fixture visualizer', exact: true })
  await project.evaluate((element: HTMLElement) => {
    element.scrollIntoView({ block: 'center' })
    element.focus({ preventScroll: true })
  })
  await expect(project).toBeFocused()
  const savedScroll = await verticalScroll(main)
  expect(savedScroll).toBeGreaterThan(0)
  const savedState = searchState(page)
  await page.keyboard.press('Enter')
  const heading = main.getByRole('heading', { level: 1, name: 'Fixture visualizer' })
  await expect(heading).toBeFocused()

  await page.goBack()
  await expect(project).toBeFocused()
  await expect.poll(() => filtersAreOpen(main)).toBe(true)
  expect(searchState(page)).toEqual(savedState)
  await expect.poll(async () => Math.abs((await verticalScroll(main)) - savedScroll)).toBeLessThanOrEqual(1)

  await page.goForward()
  await expect(heading).toBeFocused()
  const back = main.getByRole('link', { name: 'Back to projects' })
  const returnHref = new URL(await back.getAttribute('href') ?? '/', page.url())
  expect(returnHref.pathname).toBe(base + 'projects/')
  expect(returnHref.searchParams.get('view')).toBe('explorer')
  expect(returnHref.searchParams.getAll('category')).toEqual(savedState.categories)
  expect(returnHref.searchParams.getAll('tech')).toEqual(savedState.technologies)
  await back.click()
  await expect(project).toBeFocused()
  await expect.poll(() => filtersAreOpen(main)).toBe(true)
  expect(searchState(page)).toEqual(savedState)
  await expect.poll(async () => Math.abs((await verticalScroll(main)) - savedScroll)).toBeLessThanOrEqual(1)
})

test('keeps the visible search value and URL at the same Unicode limit', async ({ page }) => {
  const main = await openProjects(page)
  const search = main.getByRole('searchbox', { name: 'Search projects' })
  for (const character of ['r', '𐐷']) {
    const admitted = character.repeat(120)
    await search.fill(admitted + character)
    await expect(search).toHaveValue(admitted)
    await expect.poll(() => searchState(page).query).toBe(admitted)
  }
})

test('a fresh client route opens a detail with a safe default return', async ({ page, request }) => {
  // Boot the real built entry at a deep URL to exercise only the client router.
  // The fixture host has no SPA rewrite and static route files land in DEV-10.
  const entry = await request.get('./')
  expect(entry.ok()).toBe(true)
  const route = base + 'projects/fixture-toolkit/'
  await page.route('**' + route, (intercepted) => intercepted.fulfill({ response: entry }))
  await page.goto(route)

  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Fixture toolkit', level: 1 })).toBeVisible()
  const back = main.getByRole('link', { name: 'Back to projects' })
  await expect(back).toHaveAttribute('href', base + 'projects/')
  await back.click()
  await expectProjects(main, ['fixture-renderer', 'fixture-visualizer'])
  expect(searchState(page)).toMatchObject({ view: 'showcase', sort: 'featured', categories: [], technologies: [] })
})

test.describe('touch and responsive reflow', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('keeps filters operable and output bounded with only local requests', async ({ page }) => {
    const external: string[] = []
    page.on('request', (request) => {
      if (new URL(request.url()).origin !== 'http://127.0.0.1:4179') external.push(request.url())
    })
    const main = await openProjects(page)
    await filterToggle(main).tap()
    await main.getByRole('checkbox', { name: 'Tools', exact: true }).tap()
    await projectViews(main).getByRole('link', { name: 'Explorer' }).tap()
    await expectProjects(main, ['fixture-visualizer', 'fixture-case-study', 'fixture-toolkit'])

    for (const [width, height] of [
      [320, 568], [390, 844], [844, 390], [1024, 768], [1920, 1080], [3440, 1440], [5120, 1440],
    ] as const) {
      await page.setViewportSize({ width, height })
      await expect(main.getByRole('heading', { name: 'Projects', level: 1 })).toBeVisible()
      await expect.poll(() => page.evaluate(() => {
        const root = document.documentElement
        const main = document.querySelector('main')
        return root.scrollWidth <= root.clientWidth + 1 &&
          main !== null && main.scrollWidth <= main.clientWidth + 1
      })).toBe(true)
    }

    await page.setViewportSize({ width: 320, height: 568 })
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
    await expect.poll(() => page.evaluate(() => {
      const root = document.documentElement
      return root.scrollWidth <= root.clientWidth + 1
    })).toBe(true)
    expect(external).toEqual([])
  })
})

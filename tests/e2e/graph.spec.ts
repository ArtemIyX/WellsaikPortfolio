import { expect, test, type Locator, type Page } from '@playwright/test'

const matchingTools = ['Fixture visualizer', 'Fixture case study', 'Fixture toolkit']
const graphModule = '**/assets/ProjectGraphCanvas-*.js'

async function openProjects(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await page.getByRole('navigation', { name: 'Workspaces' }).getByRole('link', { name: 'Projects' }).click()
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Projects', level: 1 })).toBeFocused()
  return main
}

function mode(main: Locator, name: string) {
  return main.getByRole('navigation', { name: 'Project views' }).getByRole('link', { name, exact: true })
}

async function openFilters(main: Locator) {
  const toggle = main.locator('summary').filter({ hasText: /^Filters\b/ })
  if (!(await toggle.evaluate((node) => (node.parentElement as HTMLDetailsElement).open))) await toggle.click()
}

function alternative(main: Locator) {
  return main.getByRole('region', { name: 'Matching projects', exact: true })
}

function canvas(main: Locator) {
  return main.getByRole('region', { name: 'Project graph canvas', exact: true })
}

function viewport(chart: Locator) {
  return chart.locator('.vue-flow__viewport').evaluate((element) => {
    const { a, e, f } = new DOMMatrixReadOnly(getComputedStyle(element).transform)
    return { zoom: Math.round(a * 1000), x: Math.round(e), y: Math.round(f) }
  })
}

async function expectFittedNodesReachable(chart: Locator) {
  await expect(chart.locator('.node-control')).toHaveCount(8)
  await chart.evaluate(async (element) => {
    element.scrollIntoView({ block: 'center', behavior: 'instant' })
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  })
  await expect.poll(() => chart.evaluate((element) =>
    [...element.querySelectorAll('.node-control')].flatMap((node) => {
      const { left, top, width, height } = node.getBoundingClientRect()
      const hit = document.elementFromPoint(left + width / 2, top + height / 2)
      return hit && node.contains(hit) ? [] : [node.getAttribute('aria-label')]
    }),
  )).toEqual([])
}

async function pressEnter(locator: Locator) {
  await locator.focus()
  await expect(locator).toBeFocused()
  await locator.press('Enter')
}

test('Graph and its matching links follow the same filters as Showcase and Explorer', async ({ page }) => {
  const main = await openProjects(page)
  await expect(main.locator('a[data-focus-key^="project:"]')).toHaveText(['Fixture renderer', 'Fixture visualizer'])
  await openFilters(main)
  await main.getByRole('checkbox', { name: 'Tools', exact: true }).check()
  await expect(main.locator('a[data-focus-key^="project:"]')).toHaveText(matchingTools)

  await mode(main, 'Explorer').click()
  await expect(main.locator('a[data-focus-key^="project:"]')).toHaveText(matchingTools)
  await mode(main, 'Graph').click()
  await expect(alternative(main).locator('li a')).toHaveText(matchingTools)
  await expect(mode(main, 'Graph')).toHaveAttribute('aria-current', 'page')
  const chart = canvas(main)
  for (const name of matchingTools) {
    await expect(chart.getByRole('link', { name, exact: true })).toBeAttached()
  }
  await expect(chart.getByRole('link', { name: 'Fixture renderer', exact: true })).toHaveCount(0)
  const toolkit = chart.getByRole('link', { name: 'Fixture toolkit', exact: true })
  const position = () => toolkit.evaluate((node) =>
    node.closest<HTMLElement>('.vue-flow__node')?.style.transform,
  )
  const toolkitPosition = await position()
  expect(toolkitPosition).toBeTruthy()

  await openFilters(main)
  await main.getByRole('checkbox', { name: 'C++', exact: true }).check()
  await expect(alternative(main).locator('li a')).toHaveText(['Fixture toolkit'])
  await expect(chart.getByRole('link', { name: 'Fixture visualizer', exact: true })).toHaveCount(0)
  await expect(toolkit).toBeAttached()
  await expect.poll(position).toBe(toolkitPosition)

  const explorer = alternative(main).getByRole('link', { name: 'Open in Explorer' })
  const href = new URL(await explorer.getAttribute('href') ?? '/', page.url())
  expect(href.pathname).toBe('/portfolio-engine/projects/')
  expect(href.searchParams.get('view')).toBe('explorer')
  expect(href.searchParams.getAll('category')).toEqual(['tools'])
  expect(href.searchParams.getAll('tech')).toEqual(['cpp'])
  await explorer.click()
  await expect(main.locator('a[data-focus-key^="project:"]')).toHaveText(['Fixture toolkit'])
})

test('native and explicit Back restore the camera and focus to each originating Graph link', async ({ page }) => {
  const main = await openProjects(page)
  await mode(main, 'Graph').click()
  const chart = canvas(main)
  const zoomIn = main.getByRole('button', { name: 'Zoom in', exact: true })
  await expect(zoomIn).toBeVisible()
  const initial = await viewport(chart)
  await pressEnter(zoomIn)
  await expect.poll(async () => (await viewport(chart)).zoom).toBeGreaterThan(initial.zoom)

  const zoomed = await viewport(chart)
  await chart.focus()
  await chart.press('ArrowRight')
  await expect.poll(async () => (await viewport(chart)).x).not.toBe(zoomed.x)
  const category = chart.getByRole('button', { name: 'Category Rendering', exact: true })
  const renderer = chart.locator('[data-graph-node-id="project:fixture-renderer"]')
  const toolkit = chart.locator('[data-graph-node-id="project:fixture-toolkit"]')
  await pressEnter(category)
  await expect(category).toHaveAttribute('aria-pressed', 'true')
  await expect(renderer).toHaveAttribute('data-active', 'true')
  await expect(renderer).toHaveAttribute('data-dimmed', 'false')
  await expect(toolkit).toHaveAttribute('data-dimmed', 'true')

  const canvasOrigin = chart.getByRole('link', { name: 'Fixture renderer', exact: true })
  const title = main.getByRole('heading', { name: 'Fixture renderer', exact: true, level: 1 })
  await canvasOrigin.focus()
  await expect(canvasOrigin).toBeFocused()
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
  const saved = await viewport(chart)
  await canvasOrigin.press('Enter')
  await expect(title).toBeFocused()
  await page.goBack()
  await expect(canvasOrigin).toBeFocused()
  await expect.poll(() => viewport(chart)).toEqual(saved)

  await expect(renderer).toHaveAttribute('data-active', 'true')
  const listOrigin = alternative(main).getByRole('link', { name: 'Fixture renderer', exact: true })
  await listOrigin.click()
  await expect(title).toBeFocused()
  await pressEnter(main.getByRole('link', { name: 'Back to projects' }))
  await expect(listOrigin).toBeFocused()
  await expect.poll(() => viewport(chart)).toEqual(saved)

  await pressEnter(main.getByRole('button', { name: 'Fit all', exact: true }))
  await expect.poll(async () => (await viewport(chart)).zoom).toBe(initial.zoom)
  await pressEnter(main.getByRole('button', { name: 'Reset graph', exact: true }))
  await expect(renderer).toHaveAttribute('data-active', 'false')
})

test('delays the real Graph module until the first visit and recovers a stalled load', async ({ page }) => {
  let requested = false
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route(graphModule, async (route) => {
    requested = true
    await gate
    await route.continue()
  })

  try {
    await page.clock.install()
    const main = await openProjects(page)
    await mode(main, 'Explorer').click()
    await expect(main.locator('a[data-focus-key^="project:"]')).toHaveCount(4)
    expect(requested).toBe(false)
    await mode(main, 'Graph').click()
    await expect.poll(() => requested).toBe(true)
    await expect(main.getByText('Loading project graph', { exact: true })).toBeAttached()
    await expect(alternative(main).locator('li a')).toHaveCount(4)
    await expect(alternative(main).getByRole('link', { name: 'Open in Explorer' })).toBeVisible()

    await page.clock.fastForward(12_001)
    await expect(main.getByRole('heading', { name: 'Project graph could not load' })).toBeVisible()
    await expect(alternative(main).getByRole('link', { name: 'Fixture toolkit' })).toBeVisible()
    await main.getByRole('button', { name: 'Retry graph' }).click()
    await expect(main.getByText('Loading project graph', { exact: true })).toBeAttached()
    release()
    await expect(canvas(main)).toBeVisible()
    await expect(main.getByRole('button', { name: 'Retry graph' })).toHaveCount(0)
  } finally {
    release()
  }
})

test('Graph skips zero matches and recovers a failed module from the emitted route', async ({ page }) => {
  let requested = 0
  await page.route(graphModule, async (route) => {
    requested += 1
    await route.abort()
  })
  const main = await openProjects(page)
  const query = main.getByRole('searchbox', { name: 'Search projects' })
  await query.fill('unmatched project')
  await expect(main.getByRole('heading', { name: 'No matching projects' })).toBeVisible()
  await mode(main, 'Graph').click()
  await expect(mode(main, 'Graph')).toHaveAttribute('aria-current', 'page')
  await expect(main.getByRole('heading', { name: 'No matching projects' })).toBeVisible()
  await expect(main.getByRole('link', { name: 'Open in Explorer' })).toBeVisible()
  expect(requested).toBe(0)

  await main.getByRole('button', { name: 'Clear filters' }).click()
  await expect(main.getByRole('heading', { name: 'Project graph could not load' })).toBeVisible()
  await expect(alternative(main).locator('li a')).toHaveCount(4)
  const origin = alternative(main).getByRole('link', { name: 'Fixture toolkit' })
  await origin.click()
  await expect(main.getByRole('heading', { name: 'Fixture toolkit', exact: true, level: 1 })).toBeFocused()
  await page.goBack()
  await expect(origin).toBeFocused()
  await expect(main.getByRole('heading', { name: 'Project graph could not load' })).toBeVisible()

  await page.unroute(graphModule)
  const [documentResponse] = await Promise.all([
    page.waitForResponse((response) =>
      response.request().isNavigationRequest() &&
      new URL(response.url()).pathname === '/portfolio-engine/projects/',
    ),
    main.getByRole('button', { name: 'Reload page' }).click(),
  ])
  expect(documentResponse.status()).toBe(200)
  expect(new URL(documentResponse.url()).searchParams.get('view')).toBe('graph')
  await expect(canvas(main)).toBeVisible()
  await expect(alternative(main).locator('li a')).toHaveCount(4)
  await expect(mode(main, 'Graph')).toHaveAttribute('aria-current', 'page')
})

test.describe('Graph on touch-capable narrow screens', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('fits all nodes at 320 pixels and keeps a native pinch local to the graph', async ({ browserName, context, page }) => {
    test.skip(browserName !== 'chromium', 'Chrome DevTools Protocol supplies the multitouch sequence')
    await page.setViewportSize({ width: 320, height: 568 })
    const main = await openProjects(page)
    await mode(main, 'Graph').tap()
    const chart = canvas(main)
    const fit = main.getByRole('button', { name: 'Fit all', exact: true })
    await expect(fit).toBeEnabled()
    await expect(chart.locator('.vue-flow__node')).toHaveCount(8)

    const nodesFit = () => chart.evaluate((element) => {
      const area = element.getBoundingClientRect()
      return [...element.querySelectorAll('.vue-flow__node')].every((node) => {
        const bounds = node.getBoundingClientRect()
        return bounds.left >= area.left - 2 && bounds.right <= area.right + 2 &&
          bounds.top >= area.top - 2 && bounds.bottom <= area.bottom + 2
      })
    })
    await expect.poll(nodesFit).toBe(true)
    const initial = await viewport(chart)
    await expectFittedNodesReachable(chart)

    const distances = [28, 38, 51, 65, 82] as const
    const [startDistance, ...moveDistances] = distances
    const gesture = await chart.evaluate((element, gaps) => {
      const area = element.getBoundingClientRect()
      const x = Math.round(area.left + area.width / 2)
      const isPane = (point: number, row: number) =>
        document.elementFromPoint(point, row)?.matches('.vue-flow__pane') === true
      for (let y = Math.ceil(area.top + 12); y < area.bottom - 12; y += 6) {
        if (gaps.every((gap) => isPane(x - gap, y) && isPane(x + gap, y))) return { x, y }
      }
      return null
    }, distances)
    if (!gesture) throw new Error('Expected two unobstructed touch paths on the graph pane')
    const { x, y } = gesture
    const points = (distance: number) => [
      { id: 1, x: x - distance, y },
      { id: 2, x: x + distance, y },
    ]
    const session = await context.newCDPSession(page)
    try {
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(startDistance) })
      for (const distance of moveDistances) {
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(distance) })
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } finally {
      await session.detach()
    }
    await expect.poll(async () => (await viewport(chart)).zoom).toBeGreaterThan(initial.zoom)

    await chart.hover()
    const scrollPosition = () => main.evaluate((element) => (
      /^(auto|scroll|overlay)$/.test(getComputedStyle(element).overflowY)
        ? element.scrollTop
        : window.scrollY
    ))
    const pinched = await viewport(chart)
    const beforeWheel = await scrollPosition()
    await page.mouse.wheel(0, beforeWheel > 20 ? -160 : 160)
    await expect.poll(scrollPosition).not.toBe(beforeWheel)
    expect(await viewport(chart)).toEqual(pinched)

    await fit.tap()
    await expect.poll(() => viewport(chart)).toEqual(initial)
    await expect.poll(nodesFit).toBe(true)
    await expectFittedNodesReachable(chart)
  })

  test('keeps canvas local and reaches the matching list at responsive widths', async ({ page }) => {
    const externalRequests: string[] = []
    page.on('request', (request) => {
      if (new URL(request.url()).origin !== 'http://127.0.0.1:4179') externalRequests.push(request.url())
    })
    const main = await openProjects(page)
    await mode(main, 'Graph').tap()
    await expect(main.getByRole('button', { name: 'Fit all', exact: true })).toBeEnabled()
    await expectFittedNodesReachable(canvas(main))
    const zoomIn = main.getByRole('button', { name: 'Zoom in', exact: true })
    const initial = await viewport(canvas(main))
    await zoomIn.tap()
    await expect.poll(async () => (await viewport(canvas(main))).zoom).toBeGreaterThan(initial.zoom)

    for (const [width, height] of [[320, 568], [844, 390], [1024, 768], [1920, 1080], [3440, 1440], [5120, 1440]] as const) {
      await page.setViewportSize({ width, height })
      await expect.poll(() => main.evaluate((element) => (
        element.scrollWidth <= element.clientWidth + 1 &&
        document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
      ))).toBe(true)
    }
    await page.setViewportSize({ width: 320, height: 568 })
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
    await expect.poll(() => main.evaluate((element) => (
      element.scrollWidth <= element.clientWidth + 1 &&
      document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
    ))).toBe(true)
    await alternative(main).getByRole('link', { name: 'Open in Explorer' }).tap()
    await expect(mode(main, 'Explorer')).toHaveAttribute('aria-current', 'page')
    expect(externalRequests).toEqual([])
  })
})

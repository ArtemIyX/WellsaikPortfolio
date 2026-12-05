import { expect, test, type Locator, type Page } from '@playwright/test'

const base = '/portfolio-engine/'
const allIds = ['fixture-renderer', 'fixture-visualizer', 'fixture-case-study', 'fixture-toolkit']

async function openProjects(page: Page, reducedMotion: 'reduce' | 'no-preference' = 'reduce') {
  await page.emulateMedia({ reducedMotion })
  await page.goto('./')
  await page.getByRole('navigation', { name: 'Workspaces' }).getByRole('link', { name: 'Projects' }).click()
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Projects', level: 1 })).toBeFocused()
  return main
}

function projectViews(main: Locator) {
  return main.getByRole('navigation', { name: 'Project views' })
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

async function verticalScroll(main: Locator) {
  return main.evaluate((element) => {
    const scroller = element.parentElement
    const scrollTop = scroller && /^(auto|scroll|overlay)$/.test(getComputedStyle(scroller).overflowY)
      ? scroller.scrollTop
      : window.scrollY
    return Math.round(scrollTop)
  })
}

test('switches between authored Showcase ranks and the full Explorer list', async ({ page }) => {
  const main = await openProjects(page)
  const views = projectViews(main)
  await expect(views.getByRole('link', { name: 'Showcase' })).toHaveAttribute('aria-current', 'page')
  await expectProjects(main, allIds.slice(0, 2))
  await expect(main.getByRole('heading', { name: 'Featured projects' })).toHaveCSS('animation-name', 'none')
  await expect(main.locator('.showcase-entries > article').first()).toHaveCSS('opacity', '1')

  const explorer = views.getByRole('link', { name: 'Explorer' })
  await expect(explorer).toHaveAttribute('href', base + 'projects/?view=explorer')
  await explorer.click()
  await expect(explorer).toHaveAttribute('aria-current', 'page')
  await expectProjects(main, allIds)
  await expect(main.getByRole('form', { name: 'Project filters' })).toHaveCount(0)

  await page.goBack()
  await expect(views.getByRole('link', { name: 'Showcase' })).toHaveAttribute('aria-current', 'page')
  await expectProjects(main, allIds.slice(0, 2))
})

test('staggers the Showcase entrance without replaying it on mode switches', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 720 })
  const main = await openProjects(page, 'no-preference')
  const views = projectViews(main)
  const count = main.getByRole('status')
  const heading = main.getByRole('heading', { name: 'Featured projects' })
  const rows = main.locator('.showcase-entries > article')
  await expect(count).toHaveCSS('animation-name', /entry-appear/)
  await expect(heading).toHaveCSS('animation-name', /entry-appear/)
  const delays = await main.locator('[data-entry-reveal="appearing"]').evaluateAll((items) =>
    items.map((item) => Number.parseFloat(getComputedStyle(item).animationDelay)),
  )
  expect(delays[1]).toBeGreaterThan(delays[0] ?? 0)
  await expect(rows.first()).toHaveCSS('animation-name', /entry-appear/)
  await rows.last().scrollIntoViewIfNeeded()
  await expect(rows.last()).toHaveCSS('animation-name', /entry-appear/)

  await views.getByRole('link', { name: 'Explorer' }).click()
  const allProjects = main.getByRole('heading', { name: 'All projects' })
  await expect(allProjects).toHaveCSS('animation-name', 'none')
  await expect(count).toHaveCSS('opacity', '1')
  await main.getByRole('link', { name: 'Grid', exact: true }).click()
  await expect(main.locator('.project-tile').first()).toHaveCSS('animation-name', 'none')
  await views.getByRole('link', { name: 'Showcase' }).click()
  await expect(heading).toHaveCSS('animation-name', 'none')
  await expect(rows.first()).toHaveCSS('opacity', '1')
})

for (const toggle of ['project modes', 'Explorer layouts'] as const) {
  test(`crossfades and lifts only the results when switching ${toggle}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const main = await openProjects(page, 'no-preference')
    await page.evaluate(() => document.fonts.ready)
    const views = projectViews(main)
    const heading = main.getByRole('heading', { name: 'Projects', level: 1 })
    const controls = [heading, views]
    const modeStack = main.locator('.project-results > .project-view-stack')
    const isLayout = toggle === 'Explorer layouts'
    const switchGroup = isLayout ? main.getByRole('navigation', { name: 'Explorer layout' }) : views
    const stack = isLayout ? main.locator('.explorer-layout-stack') : modeStack

    if (isLayout) {
      await views.getByRole('link', { name: 'Explorer' }).click()
      await expect(modeStack.locator(':scope > .project-view-enter-active')).toHaveCount(0)
      controls.push(main.getByRole('heading', { name: 'All projects' }), switchGroup)
    }
    const measure = () => Promise.all(controls.map((control) => control.boundingBox()))
    const before = await measure()
    async function expectControlsInPlace() {
      const after = await measure()
      for (const [index, start] of before.entries()) {
        const end = after[index]
        if (!start || !end) throw new Error('Missing Projects controls')
        for (const property of ['x', 'y', 'width', 'height'] as const) {
          expect(end[property]).toBeCloseTo(start[property], 1)
        }
      }
    }
    const outgoing = stack.locator(':scope > .project-view[inert]')
    const incoming = stack.locator(':scope > .project-view:not([inert])')
    const original = switchGroup.getByRole('link', { name: isLayout ? 'List' : 'Showcase' })
    const alternate = switchGroup.getByRole('link', { name: isLayout ? 'Grid' : 'Explorer' })

    await page.addStyleTag({ content: `
      @media (prefers-reduced-motion: no-preference) {
        .project-view-enter-active, .project-view-leave-active { transition-duration: 800ms !important; }
      }
    ` })
    await alternate.click()
    await expect(outgoing).toHaveCount(1)
    await expect(outgoing).toHaveAttribute('aria-hidden', 'true')
    await expect(main.getByRole('link', { name: 'Fixture renderer', exact: true })).toHaveCount(1)
    await expect(outgoing.locator('[data-focus-key]')).toHaveCount(0)
    await expect.poll(() => stack.evaluate((element) => {
      const oldView = element.querySelector<HTMLElement>(':scope > .project-view[inert]')
      const newView = element.querySelector<HTMLElement>(':scope > .project-view:not([inert])')
      if (!oldView || !newView) return false
      const oldStyle = getComputedStyle(oldView)
      const newStyle = getComputedStyle(newView)
      const oldOpacity = Number(oldStyle.opacity)
      const newOpacity = Number(newStyle.opacity)
      const offset = Number.parseFloat(newStyle.translate.split(' ')[1] ?? '')
      return oldStyle.position === 'absolute' &&
        oldOpacity > 0 && oldOpacity < 1 && newOpacity > 0 && newOpacity < 1 && offset > 0
    })).toBe(true)
    await expectControlsInPlace()

    await original.click()
    await expect(original).toHaveAttribute('aria-current', 'page')
    await alternate.click()
    await expect(alternate).toHaveAttribute('aria-current', 'page')
    await expect(outgoing).toHaveCount(0)
    await expect(incoming).toHaveCSS('opacity', '1')
    await expect(incoming).toHaveCSS('translate', 'none')
    await expectControlsInPlace()

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await original.click()
    await expect(incoming).toHaveCSS('opacity', '1')
    await expect(incoming).toHaveCSS('translate', 'none')
  })
}

for (const layout of ['list', 'grid'] as const) {
  test(`reveals Explorer ${layout} when opening it directly`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('./projects/?view=explorer' + (layout === 'grid' ? '&layout=grid' : ''))
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { name: 'All projects' })).toHaveCSS('animation-name', /entry-appear/)
    const row = main.locator(layout === 'grid' ? '.project-tile' : 'article[data-display="explorer"]').first()
    await expect(row).toHaveCSS('animation-name', /entry-appear/)
    const link = row.getByRole('link', { name: 'Fixture renderer', exact: true })
    await link.focus()
    await expect(link).toBeFocused()
    await expect(row).toHaveCSS('animation-name', 'none')
    await expect(row).toHaveCSS('opacity', '1')
  })
}

test('sizes Grid tiles by authored importance and keeps project return in Grid', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 810 })
  const main = await openProjects(page)
  await projectViews(main).getByRole('link', { name: 'Explorer' }).click()
  const layouts = main.getByRole('navigation', { name: 'Explorer layout' })
  const list = layouts.getByRole('link', { name: 'List' })
  const grid = layouts.getByRole('link', { name: 'Grid' })
  await expect(list).toHaveAttribute('aria-current', 'page')
  await grid.click()
  await expect(grid).toHaveAttribute('aria-current', 'page')
  await expect(page).toHaveURL(/[?]view=explorer&layout=grid$/)
  await expectProjects(main, allIds)

  const sizes = await main.locator('.project-tile').evaluateAll((tiles) => tiles.map((tile) => {
    const { width, height } = tile.getBoundingClientRect()
    return { width, height }
  }))
  const [largest, prominent, standard] = sizes
  expect(largest?.width).toBeGreaterThan(standard?.width ?? 0)
  expect(largest?.height).toBeGreaterThan(prominent?.height ?? 0)
  expect(prominent?.width).toBeGreaterThan(standard?.width ?? 0)

  await page.reload()
  await expect(grid).toHaveAttribute('aria-current', 'page')
  const project = main.getByRole('link', { name: 'Fixture renderer', exact: true })
  await project.click()
  await main.getByRole('link', { name: 'Back to projects' }).click()
  await expect(grid).toHaveAttribute('aria-current', 'page')
  await expect(project).toBeFocused()

  await list.click()
  await expect(list).toHaveAttribute('aria-current', 'page')
  await expect(page).toHaveURL(/[?]view=explorer$/)
  await page.goBack()
  await expect(grid).toHaveAttribute('aria-current', 'page')
})

for (const viewport of [{ width: 1440, height: 810 }, { width: 390, height: 844 }]) {
  test(`keeps the Projects header and view switch in place while switching views at ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    const main = await openProjects(page)
    await page.evaluate(() => document.fonts.ready)
    const views = projectViews(main)
    const heading = main.getByRole('heading', { name: 'Projects', level: 1 })
    const explorer = views.getByRole('link', { name: 'Explorer', exact: true })
    const showcase = views.getByRole('link', { name: 'Showcase', exact: true })
    const controls = [heading, views]
    const measure = () => Promise.all(controls.map((control) => control.boundingBox()))

    async function switchAndVerify(link: Locator) {
      await link.scrollIntoViewIfNeeded()
      const expected = await measure()
      expect(expected.every(Boolean)).toBe(true)
      await link.click()
      await expect(link).toHaveAttribute('aria-current', 'page')
      await expect.poll(measure).toEqual(expected)
    }

    await expect(views.getByRole('link')).toHaveText(['Showcase', 'Explorer'])
    await expect(main.getByRole('searchbox')).toHaveCount(0)
    await switchAndVerify(explorer)
    await expectProjects(main, allIds)
    await switchAndVerify(showcase)
    await expectProjects(main, allIds.slice(0, 2))
  })
}

test('restores Explorer, scroll and focus on native and explicit return', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 568 })
  const main = await openProjects(page)
  await projectViews(main).getByRole('link', { name: 'Explorer' }).click()
  await expectProjects(main, allIds)

  const project = main.getByRole('link', { name: 'Fixture visualizer', exact: true })
  await project.evaluate((element: HTMLElement) => {
    element.scrollIntoView({ block: 'center' })
    element.focus({ preventScroll: true })
  })
  await expect(project).toBeFocused()
  const savedScroll = await verticalScroll(main)
  expect(savedScroll).toBeGreaterThan(0)
  const savedUrl = page.url()
  await page.keyboard.press('Enter')
  const heading = main.getByRole('heading', { level: 1, name: 'Fixture visualizer' })
  await expect(heading).toBeFocused()

  await page.goBack()
  await expect(project).toBeFocused()
  await expect(page).toHaveURL(savedUrl)
  await expect.poll(async () => Math.abs((await verticalScroll(main)) - savedScroll)).toBeLessThanOrEqual(1)

  await page.goForward()
  await expect(heading).toBeFocused()
  const back = main.getByRole('link', { name: 'Back to projects' })
  const returnHref = new URL(await back.getAttribute('href') ?? '/', page.url())
  expect(returnHref.pathname).toBe(base + 'projects/')
  expect(returnHref.search).toBe('?view=explorer')
  await back.click()
  await expect(project).toBeFocused()
  await expect(page).toHaveURL(savedUrl)
  await expect.poll(async () => Math.abs((await verticalScroll(main)) - savedScroll)).toBeLessThanOrEqual(1)
})

test('opens old project bookmarks with supported views intact and retired parameters removed', async ({ page }) => {
  await page.goto('./projects/?view=graph&q=obsolete&tech=cpp&sort=title-asc')
  const main = page.getByRole('main')
  await expect(projectViews(main).getByRole('link', { name: 'Showcase' })).toHaveAttribute('aria-current', 'page')
  await expect.poll(() => new URL(page.url()).search).toBe('')
  await expectProjects(main, allIds.slice(0, 2))
  await expect(main.getByRole('searchbox')).toHaveCount(0)
  await expect(main.getByRole('combobox', { name: 'Sort projects' })).toHaveCount(0)
  await expect(projectViews(main).getByRole('link', { name: 'Graph' })).toHaveCount(0)

  await page.goto('./projects/?view=explorer&q=obsolete&category=tools&sort=recent')
  await expect(projectViews(main).getByRole('link', { name: 'Explorer' })).toHaveAttribute('aria-current', 'page')
  await expect.poll(() => new URL(page.url()).search).toBe('?view=explorer')
  await expectProjects(main, allIds)
})

test('a fresh static project detail opens with a safe default return', async ({ page }) => {
  const response = await page.goto(base + 'projects/fixture-toolkit/')
  expect(response?.status()).toBe(200)

  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Fixture toolkit', level: 1 })).toBeVisible()
  const back = main.getByRole('link', { name: 'Back to projects' })
  await expect(back).toHaveAttribute('href', base + 'projects/')
  await back.click()
  await expectProjects(main, ['fixture-renderer', 'fixture-visualizer'])
  expect(new URL(page.url()).search).toBe('')
})

test.describe('touch and responsive reflow', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('keeps the view switch operable and output bounded with only local requests', async ({ page }) => {
    const external: string[] = []
    page.on('request', (request) => {
      if (new URL(request.url()).origin !== 'http://127.0.0.1:4179') external.push(request.url())
    })
    const main = await openProjects(page)
    await projectViews(main).getByRole('link', { name: 'Explorer' }).tap()
    await main.getByRole('navigation', { name: 'Explorer layout' }).getByRole('link', { name: 'Grid' }).tap()
    await expectProjects(main, allIds)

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

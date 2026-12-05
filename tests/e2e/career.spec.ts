import { expect, test, type Locator, type Page } from '@playwright/test'

const base = '/portfolio-engine/'

async function openCareer(page: Page, reducedMotion: 'reduce' | 'no-preference' = 'reduce') {
  await page.emulateMedia({ reducedMotion })
  await page.goto('./')
  await page.getByRole('navigation', { name: 'Workspaces' }).getByRole('link', { name: 'Career' }).click()
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Career', level: 1 })).toBeFocused()
  return main
}

function datedRoles(main: Locator) {
  return main.getByRole('list', { name: 'Dated roles' })
}

function verticalScroll(page: Page) {
  return page.evaluate(() => {
    const workspace = document.querySelector<HTMLElement>('.workspace-scroll')
    if (workspace && getComputedStyle(workspace).overflowY === 'auto') return workspace.scrollTop
    return document.scrollingElement?.scrollTop ?? 0
  })
}

async function focusLink(link: Locator) {
  await link.evaluate((element: HTMLAnchorElement) => {
    element.scrollIntoView({ block: 'center' })
    element.focus({ preventScroll: true })
  })
  await expect(link).toBeFocused()
}

test('reads overlapping roles and independently dated projects in one timeline', async ({ page }) => {
  const main = await openCareer(page)
  const timeline = datedRoles(main)
  await expect(timeline.locator(':scope > li').first()).toHaveCSS('animation-name', 'none')
  await expect(timeline.getByRole('heading', { level: 2 })).toHaveText([
    'Overlapping fixture role',
    'Rendering fixture role',
  ])
  const ongoing = timeline.getByRole('article', { name: 'Overlapping fixture role' })
  const rendering = timeline.getByRole('article', { name: 'Rendering fixture role' })
  await expect(ongoing.locator('.career-period')).toContainText('2022 to Present')
  await expect(rendering.locator('.career-period')).toContainText('2019 to Feb 2023')
  await expect(ongoing.getByText('Year-only start', { exact: true })).toBeVisible()
  await expect(rendering.getByText('Year-only start', { exact: true })).toBeVisible()
  await expect(rendering.getByText('Created the two-pass diagram used in the fixture gallery.')).toBeVisible()
  await expect(ongoing.locator('.career-project-period')).toHaveText('Oct 2022 to Aug 2023')
  await expect(ongoing.getByRole('link', { name: 'Fixture case study', exact: true }))
    .toHaveAttribute('href', base + 'projects/fixture-case-study/')
  await expect(ongoing.getByRole('link', { name: 'Fixture studio', exact: true }))
    .toHaveAttribute('href', base + 'career/studios/fixture-studio/')
  await expect(ongoing.getByRole('link', { name: 'Fixture studio', exact: true }))
    .toHaveCSS('text-decoration-line', 'none')
  await expect(ongoing.getByRole('link', { name: 'Fixture case study', exact: true }))
    .toHaveCSS('text-decoration-line', 'none')
  await expect(main.getByRole('link', { name: 'Overlapping fixture role', exact: true })).toHaveCount(0)

  const undated = main.getByRole('region', { name: 'Undated work' })
  await expect(undated.getByRole('heading', { name: 'Undated fixture role' })).toBeVisible()
  await expect(undated.getByRole('link', { name: 'Fixture studio with undated work', exact: true }))
    .toHaveAttribute('href', base + 'career/studios/fixture-undated-studio/')
  await expect(timeline.getByRole('heading', { name: 'Undated fixture role' })).toHaveCount(0)
  await expect(main.getByRole('button', { name: /Zoom in|Zoom out|Fit timeline/i })).toHaveCount(0)
})

test('staggers visible Career entries and reveals later sections on scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const main = await openCareer(page, 'no-preference')
  const rows = datedRoles(main).locator(':scope > li')
  await expect(rows.first()).toHaveCSS('animation-name', /entry-appear/)
  await expect(rows.last()).toHaveCSS('animation-name', /entry-appear/)
  const delays = await rows.evaluateAll((items) => items.map((item) =>
    Number.parseFloat(getComputedStyle(item).animationDelay),
  ))
  expect(delays[1]).toBeGreaterThan(delays[0] ?? 0)

  const undated = main.getByRole('region', { name: 'Undated work' })
  const undatedHeading = undated.getByRole('heading', { level: 2 })
  await expect(undatedHeading).toHaveCSS('opacity', '0')
  await undatedHeading.scrollIntoViewIfNeeded()
  await expect(undatedHeading).toHaveCSS('animation-name', /entry-appear/)
  const undatedEntry = undated.getByRole('listitem')
  await undatedEntry.scrollIntoViewIfNeeded()
  await expect(undatedEntry).toHaveCSS('opacity', '1')

  const studios = main.getByRole('region', { name: 'Studios' })
  const studioRow = studios.getByRole('listitem')
  await studioRow.scrollIntoViewIfNeeded()
  await expect(studios.getByRole('heading', { level: 2 })).toHaveCSS('animation-name', /entry-appear/)
  await expect(studioRow).toHaveCSS('animation-name', /entry-appear/)
  await expect(studioRow).toHaveCSS('opacity', '1')

  await rows.first().scrollIntoViewIfNeeded()
  await expect(rows.first()).toHaveCSS('opacity', '1')
})

for (const { layout, width, height } of [
  { layout: 'desktop', width: 1280, height: 520 },
  { layout: 'portrait', width: 390, height: 568 },
]) {
  test(`restores the originating link and page scroll after Career detail navigation on ${layout}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const main = await openCareer(page, 'no-preference')
    const role = datedRoles(main).getByRole('article', { name: 'Rendering fixture role' })
    const studioLink = role.getByRole('link', { name: 'Fixture studio', exact: true })
    await focusLink(studioLink)
    const studioScroll = await verticalScroll(page)
    expect(studioScroll).toBeGreaterThan(0)
    await page.keyboard.press('Enter')
    const studioHeading = main.getByRole('heading', { level: 1, name: 'Fixture studio' })
    await expect(studioHeading).toBeFocused()
    await expect(main.getByRole('heading', { level: 2 })).toHaveText([
      'Rendering fixture role', 'Overlapping fixture role',
    ])
    await expect(main.getByText('Maintained geometry and lighting examples.')).toBeVisible()
    await expect(main.getByRole('list', { name: 'Technologies' }).first()).toContainText('C++')

    const related = main.getByRole('link', { name: 'Fixture case study', exact: true })
    await focusLink(related)
    await page.keyboard.press('Enter')
    await expect(main.getByRole('heading', { level: 1, name: 'Fixture case study' })).toBeFocused()
    await page.goBack()
    await expect(related).toBeFocused()
    await page.goBack()
    await expect(studioLink).toBeFocused()
    await expect(role.locator('..')).toHaveCSS('opacity', '1')
    await expect.poll(async () => Math.abs((await verticalScroll(page)) - studioScroll)).toBeLessThanOrEqual(1)

    await page.keyboard.press('Enter')
    await expect(studioHeading).toBeFocused()
    await main.getByRole('link', { name: 'Back to career' }).click()
    await expect(studioLink).toBeFocused()
    await expect.poll(async () => Math.abs((await verticalScroll(page)) - studioScroll)).toBeLessThanOrEqual(1)

    const projectLink = role.getByRole('link', { name: 'Fixture renderer', exact: true })
    await focusLink(projectLink)
    const projectScroll = await verticalScroll(page)
    expect(projectScroll).toBeGreaterThan(0)
    await page.keyboard.press('Enter')
    const projectHeading = main.getByRole('heading', { level: 1, name: 'Fixture renderer' })
    await expect(projectHeading).toBeFocused()
    await page.goBack()
    await expect(projectLink).toBeFocused()
    await expect.poll(async () => Math.abs((await verticalScroll(page)) - projectScroll)).toBeLessThanOrEqual(1)

    await page.keyboard.press('Enter')
    await expect(projectHeading).toBeFocused()
    const careerReturn = main.getByRole('link', { name: 'Back to career' })
    await expect(careerReturn).toHaveAttribute('href', base + 'career/')
    await careerReturn.click()
    await expect(projectLink).toBeFocused()
    await expect.poll(async () => Math.abs((await verticalScroll(page)) - projectScroll)).toBeLessThanOrEqual(1)
  })
}

test.describe('portrait touch controls', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('opens the project directly from its name', async ({ page }) => {
    const main = await openCareer(page)
    await datedRoles(main).getByRole('link', { name: 'Fixture case study', exact: true }).tap()
    await expect(main.getByRole('heading', { level: 1, name: 'Fixture case study' })).toBeVisible()
  })
})

test('keeps the dates beside desktop entries and above portrait entries without horizontal overflow', async ({ page }) => {
  const main = await openCareer(page)
  const timeline = datedRoles(main)

  for (const [width, height] of [
    [320, 568], [390, 844], [1024, 768], [1920, 1080], [3440, 1440], [5120, 1440],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(timeline).toBeVisible()
    await expect.poll(() => page.evaluate(() => {
      const root = document.documentElement
      const targets = [root, document.querySelector('main'), document.querySelector('.workspace-scroll')]
      return targets.every((element) => element && element.scrollWidth <= element.clientWidth + 1)
    })).toBe(true)
    const first = timeline.getByRole('article', { name: 'Overlapping fixture role' })
    const date = await first.locator('.career-period').boundingBox()
    const title = await first.getByRole('heading', { level: 2 }).boundingBox()
    if (!date || !title) throw new Error('Expected the role date and heading to have bounds.')
    if (width <= 390) expect(date.y + date.height).toBeLessThanOrEqual(title.y)
    else expect(date.x + date.width).toBeLessThanOrEqual(title.x)
  }

  await page.setViewportSize({ width: 320, height: 568 })
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  await expect.poll(() => page.evaluate(() => {
    const root = document.documentElement
    return root.scrollWidth <= root.clientWidth + 1
  })).toBe(true)
  await expect(timeline.getByRole('link', { name: 'Fixture case study', exact: true })).toBeVisible()
})

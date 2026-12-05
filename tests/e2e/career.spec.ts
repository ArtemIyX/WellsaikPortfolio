import { expect, test, type Locator, type Page } from '@playwright/test'

async function openCareer(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await page.getByRole('navigation', { name: 'Workspaces' }).getByRole('link', { name: 'Career' }).click()
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Career', level: 1 })).toBeFocused()
  return main
}

async function activateWithKeyboard(page: Page, control: Locator) {
  await control.focus()
  await expect(control).toBeFocused()
  await page.keyboard.press('Enter')
}

function chart(main: Locator) {
  return main.getByRole('region', { name: 'Employment timeline chart' })
}

function viewport(region: Locator) {
  return region.evaluate((element) => ({
    horizontal: Math.round(element.scrollLeft),
    track: element.scrollWidth,
    pane: element.clientWidth,
  }))
}

test('joins approved roles, independent project periods, and undated studio entries', async ({ page }) => {
  const main = await openCareer(page)
  const timeline = chart(main)
  const role = timeline.getByRole('button', { name: /Role: Rendering fixture role/ })
  const overlap = timeline.getByRole('button', { name: /Role: Overlapping fixture role/ })
  const project = timeline.getByRole('button', { name: /Project: Fixture case study/ })
  await expect(role).toHaveAccessibleName(/2019 to Feb 2023.*Year-only dates are approximate/)
  await expect(overlap).toHaveAccessibleName(/2022 to Present/)
  await expect(project).toHaveAccessibleName(/Oct 2022 to Aug 2023/)
  await expect(timeline.getByRole('button', { name: /Undated fixture role/ })).toHaveCount(0)

  const [first, second] = await Promise.all([role.boundingBox(), overlap.boundingBox()])
  expect(first).not.toBeNull()
  expect(second).not.toBeNull()
  expect(first?.y).not.toBe(second?.y)

  await activateWithKeyboard(page, project)
  const roleHeading = main.getByRole('heading', { name: 'Overlapping fixture role' })
  await expect(roleHeading).toBeFocused()
  await expect(project).toHaveAttribute('aria-pressed', 'true')

  const studios = main.getByRole('region', { name: 'Studios' })
  await expect(studios.getByRole('heading', { level: 3 })).toHaveText([
    'Fixture studio', 'Fixture studio with undated work',
  ])
  await expect(studios.getByRole('img', { name: 'Fixture studio mark' })).toHaveAttribute('width', '128')
  await expect(studios.getByRole('heading', { name: 'Undated fixture role' })).toBeVisible()
  await expect(studios.getByText('Created the two-pass diagram used in the fixture gallery.')).toBeVisible()
})

for (const { layout, width, height } of [
  { layout: 'desktop', width: 1280, height: 720 },
  { layout: 'portrait', width: 390, height: 844 },
]) {
  test(`restores Career zoom, horizontal scroll and selection after studio navigation on ${layout}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const main = await openCareer(page)
    const timeline = chart(main)
    const role = timeline.getByRole('button', { name: /Role: Rendering fixture role/ })

    await activateWithKeyboard(page, role)
    await expect(main.getByRole('heading', { name: 'Rendering fixture role' })).toBeFocused()

    const fitted = await viewport(timeline)
    const zoom = main.getByRole('button', { name: 'Zoom in' })
    await activateWithKeyboard(page, zoom)
    await expect(zoom).toBeFocused()
    await expect.poll(async () => (await viewport(timeline)).track).toBeGreaterThan(fitted.track)
    await timeline.focus()
    await expect(timeline).toBeFocused()
    await page.keyboard.press('End')
    await expect.poll(async () => (await viewport(timeline)).horizontal).toBeGreaterThan(0)
    const stored = await viewport(timeline)

    const openStudio = main.getByRole('link', { name: 'View studio: Fixture studio', exact: true })
    await expect(openStudio).toHaveAttribute('href', '/portfolio-engine/career/studios/fixture-studio/')
    await activateWithKeyboard(page, openStudio)
    await expect(main.getByRole('heading', { level: 1, name: 'Fixture studio' })).toBeFocused()
    await expect(main.getByRole('heading', { level: 2 })).toHaveText([
      'Rendering fixture role', 'Overlapping fixture role',
    ])
    await expect(main.getByText('Maintained geometry and lighting examples.')).toBeVisible()
    await expect(main.getByRole('list', { name: 'Technologies' }).first()).toContainText('C++')

    const related = main.getByRole('link', { name: 'Fixture case study', exact: true })
    await activateWithKeyboard(page, related)
    await expect(main.getByRole('heading', { level: 1, name: 'Fixture case study' })).toBeFocused()
    await page.goBack()
    await expect(related).toBeFocused()

    await page.goBack()
    await expect(openStudio).toBeFocused()
    await expect(role).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => viewport(timeline)).toEqual(stored)

    await page.keyboard.press('Enter')
    await expect(main.getByRole('heading', { level: 1, name: 'Fixture studio' })).toBeVisible()
    await main.getByRole('link', { name: 'Back to career' }).click()
    await expect(openStudio).toBeFocused()
    await expect(role).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => viewport(timeline)).toEqual(stored)
  })
}

test.describe('portrait touch controls', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('zooms with touch and keeps the chart scroll local', async ({ page, context, browserName }) => {
    const main = await openCareer(page)
    const timeline = chart(main)
    const fitted = await viewport(timeline)
    const zoom = main.getByRole('button', { name: 'Zoom in' })
    await zoom.tap()
    await expect.poll(async () => (await viewport(timeline)).track).toBeGreaterThan(fitted.track)
    await main.getByRole('button', { name: 'Fit timeline' }).tap()
    await expect.poll(() => viewport(timeline)).toEqual(fitted)

    if (browserName === 'chromium') {
      await zoom.tap()
      await expect.poll(async () => (await viewport(timeline)).track).toBeGreaterThan(fitted.track)
      await timeline.scrollIntoViewIfNeeded()
      const box = await timeline.boundingBox()
      if (!box) throw new Error('Expected the timeline viewport')
      const session = await context.newCDPSession(page)
      const x = box.x + box.width * 0.8
      const y = box.y + box.height * 0.5
      const before = (await viewport(timeline)).horizontal
      try {
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        for (const shift of [0.1, 0.2, 0.35, 0.5]) {
          await session.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: x - box.width * shift, y }],
          })
        }
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await expect.poll(async () => (await viewport(timeline)).horizontal).toBeGreaterThan(before)
      } finally {
        await session.detach()
      }
    }
  })
})

test('keeps career content reflowed at portrait, desktop ratios, and 200 percent text', async ({ page }) => {
  const main = await openCareer(page)
  const timeline = chart(main)

  for (const [width, height] of [
    [320, 568], [390, 844], [1024, 768], [1920, 1080], [3440, 1440], [5120, 1440],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(timeline).toBeVisible()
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
})

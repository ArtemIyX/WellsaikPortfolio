import { expect, test, type Locator, type Page } from '@playwright/test'

const projectsChunk = /\/assets\/ProjectsPage-[\w-]+\.js(?:\?|$)/
const careerChunk = /\/assets\/CareerPage-[\w-]+\.js(?:\?|$)/

async function overview(page: Page) {
  await page.goto('./')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Fixture Portfolio', level: 1 })).toBeVisible()
  return main
}

function controlStyle(control: Locator) {
  return control.evaluate((element) => {
    const style = getComputedStyle(element)
    return {
      background: style.backgroundColor,
      border: style.borderColor,
      underline: style.textDecorationLine,
      translate: style.translate,
    }
  })
}

test('tints and outlines arrow-free actions on hover and depresses them on click', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const main = await overview(page)
  await expect(page.locator('.shell')).not.toHaveAttribute('data-opening', 'true')
  const actions = [
    main.getByRole('link', { name: 'View projects', exact: true }),
    main.getByRole('link', { name: 'View career', exact: true }),
    main.getByRole('link', { name: 'Open CV', exact: true }),
  ]

  for (const action of actions) {
    await page.mouse.move(0, 0)
    await expect(action.locator('svg')).toHaveCount(0)
    const resting = await controlStyle(action)
    const bounds = await action.boundingBox()

    await action.hover()
    await expect.poll(async () => (await controlStyle(action)).background).not.toBe(resting.background)
    await expect.poll(async () => (await controlStyle(action)).border).not.toBe(resting.border)
    await expect(action.locator('svg')).toHaveCount(0)
    expect(await action.boundingBox()).toEqual(bounds)
    const hover = await controlStyle(action)
    expect(hover.underline).toBe('none')
    expect(hover.translate).toBe('none')

    await action.evaluate((element) => {
      element.addEventListener('click', (event) => event.preventDefault(), { once: true, capture: true })
    })
    await page.mouse.down()
    try {
      await expect(action).toHaveAttribute('data-pressed', 'true')
      await expect.poll(async () => (await controlStyle(action)).translate).not.toBe('none')
      expect((await controlStyle(action)).background).not.toBe(hover.background)
    } finally {
      await page.mouse.up()
    }
    await page.mouse.move(0, 0)
    await expect.poll(async () => (await controlStyle(action)).translate).toBe('none')
    expect(await action.boundingBox()).toEqual(bounds)
  }
})

test('keeps focus and color feedback with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const main = await overview(page)
  const career = main.getByRole('link', { name: 'View career', exact: true })
  await page.keyboard.press('Tab')
  await career.focus()
  await expect(career).toBeFocused()
  await expect(career).toHaveCSS('outline-style', 'solid')
  expect(await career.evaluate((element) => element.matches(':focus-visible'))).toBe(true)

  await career.hover()
  const hover = await controlStyle(career)
  await page.mouse.down()
  try {
    await expect.poll(async () => (await controlStyle(career)).background).not.toBe(hover.background)
    const pressed = await controlStyle(career)
    expect(pressed.translate).toBe('none')
  } finally {
    await page.mouse.move(0, 0)
    await page.mouse.up()
  }
  await career.press('Enter')
  await expect(main.getByRole('heading', { name: 'Career', level: 1 })).toBeVisible()
})

test('gives the contact tiles a focus indicator and press feedback', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('./contacts/')
  const tile = page.getByRole('main').getByRole('link', { name: 'LinkedIn', exact: true })
  await tile.focus()
  await expect(tile).toHaveCSS('outline-style', 'solid')
  await tile.hover()
  await expect(tile).toHaveCSS('text-decoration-line', 'none')
  await page.mouse.down()
  try {
    await expect(tile).toHaveCSS('scale', '0.985')
  } finally {
    await page.mouse.move(0, 0)
    await page.mouse.up()
  }
  await expect(tile).toHaveCSS('scale', 'none')
})

test.describe('touch press feedback', () => {
  test.use({ hasTouch: true })

  test('shows a pressed CV action during touch contact', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'Holding a touch contact uses Chromium input events.')
    const main = await overview(page)
    const cv = main.getByRole('link', { name: 'Open CV', exact: true })
    await cv.scrollIntoViewIfNeeded()
    const resting = await controlStyle(cv)
    const rect = await cv.boundingBox()
    expect(rect).not.toBeNull()
    if (!rect) return
    const input = await context.newCDPSession(page)
    try {
      await input.send('Input.dispatchTouchEvent', {
        type: 'touchStart', touchPoints: [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }],
      })
      await expect.poll(async () => (await controlStyle(cv)).background).not.toBe(resting.background)
    } finally {
      await input.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
      await input.detach()
    }
    await expect.poll(async () => (await controlStyle(cv)).background).toBe(resting.background)
    await expect(cv).toHaveAttribute('target', '_blank')
  })
})

for (const [chunk, action, heading] of [
  [projectsChunk, 'View projects', 'Projects'],
  [careerChunk, 'View career', 'Career'],
] as const) {
  test(`keeps ${action} visible and busy while its route loads`, async ({ page }) => {
    let release!: () => void
    const gate = new Promise<void>((resolve) => { release = resolve })
    await page.route(chunk, async (route) => {
      await gate
      await route.continue()
    })

    try {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const time = new Date('2026-03-01T10:00:00Z')
      await page.clock.install({ time })
      await page.clock.pauseAt(new Date(time.getTime() + 1_000))
      const main = await overview(page)
      const link = main.getByRole('link', { name: action, exact: true })
      const bounds = await link.boundingBox()
      const request = page.waitForRequest(chunk)
      await link.click()
      await request
      await page.clock.runFor(75)
      await expect(link).not.toHaveAttribute('aria-busy', 'true')
      await page.clock.runFor(175)
      await expect(link).toBeVisible()
      await expect(link).toHaveAttribute('aria-busy', 'true')
      await expect(link.locator('.control-loading')).toBeVisible()
      expect(await link.boundingBox()).toEqual(bounds)
      await expect(main.getByText('Loading workspace', { exact: true })).toHaveCount(0)

      release()
      const target = main.getByRole('heading', { name: heading, level: 1 })
      await expect(target).toBeVisible()
      await page.clock.runFor(50)
      await expect(target).toBeFocused()
      await page.goBack()
      await expect(link).toBeVisible()
      await expect(link).not.toHaveAttribute('aria-busy', 'true')
    } finally {
      release()
    }
  })
}

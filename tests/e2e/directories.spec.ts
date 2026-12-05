import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const emailAddress = 'fixture@example.com'
const expectedCv = '/portfolio-engine/media/profile/fixture-cv.pdf'
const testedWorkspaces = [
  ['Overview', 'Fixture Portfolio'],
  ['Links', 'Around the web'],
  ['Contacts', 'Fixture Portfolio'],
] as const

function openWorkspace(page: Page, name: string) {
  return page
    .getByRole('navigation', { name: 'Workspaces' })
    .getByRole('link', { name, exact: true })
}

function checkReflow(page: Page) {
  return expect
    .poll(() =>
      page.evaluate(() => {
        const root = document.documentElement
        const main = document.querySelector('main')
        return (
          root.scrollWidth <= root.clientWidth + 1 &&
          main !== null &&
          main.scrollWidth <= main.clientWidth + 1
        )
      }),
    )
    .toBe(true)
}

test('recruiter follows Overview, Career and a selected project, then opens professional Contacts', async ({
  page,
}) => {
  // The text and primary links are usable even when the decorative worker cannot render.
  await page.addInitScript(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'transferControlToOffscreen', {
      configurable: true,
      value: undefined,
    })
  })
  await page.goto('./')

  const main = page.getByRole('main')
  const heading = main.getByRole('heading', { level: 1 })
  await expect(heading).toHaveText('Fixture Portfolio')
  await expect(page).toHaveTitle('Portfolio Engine browser fixture')
  await expect(main.getByRole('link', { name: 'Open CV', exact: true })).toHaveAttribute(
    'href',
    expectedCv,
  )

  const career = main.getByRole('link', { name: 'View career', exact: true })
  await career.focus()
  await page.keyboard.press('Enter')
  await expect(heading).toHaveText('Career')
  await page.goBack()
  await expect(heading).toHaveText('Fixture Portfolio')
  await expect(heading).toBeFocused()

  const project = main.getByRole('link', { name: 'Fixture renderer', exact: true })
  await project.focus()
  await expect(project).toBeFocused()
  await expect(project).toBeInViewport()
  await project.press('Enter')
  await expect(heading).toHaveText('Fixture renderer')
  await expect(heading).toBeFocused()
  await page.goBack()
  await expect(heading).toHaveText('Fixture Portfolio')

  await openWorkspace(page, 'Contacts').click()
  await expect(heading).toHaveText('Fixture Portfolio')
  await expect(page).toHaveURL(/\/portfolio-engine\/contacts\/$/)
  await expect(page).toHaveTitle('Contacts | Portfolio Engine browser fixture')
  await expect(main.getByRole('link', { name: emailAddress })).toHaveAttribute(
    'href',
    'mailto:' + emailAddress,
  )
})

test('keeps community and professional routes distinct and requests only repository resources', async ({
  page,
  request,
}) => {
  const unexpected: string[] = []
  page.on('request', (outgoing) => {
    const requested = new URL(outgoing.url())
    if (
      (requested.protocol === 'https:' || requested.protocol === 'http:') &&
      (requested.origin !== 'http://127.0.0.1:4179' ||
        !requested.pathname.startsWith('/portfolio-engine/'))
    ) {
      unexpected.push(requested.href)
    }
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./?view=fixture')

  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Fixture Portfolio')
  await expect(page).toHaveTitle('Portfolio Engine browser fixture')
  await openWorkspace(page, 'Links').click()
  await expect(page).toHaveURL(/\/portfolio-engine\/links\/$/)
  await expect(page).toHaveTitle('Around the web | Portfolio Engine browser fixture')
  await expect(main.getByRole('heading', { name: 'Around the web', level: 1 })).toBeFocused()
  await expect(main.getByRole('heading', { name: 'Community' })).toHaveCount(0)
  await expect(main.getByRole('heading', { name: 'Empty group' })).toHaveCount(0)
  await expect(main.getByRole('link', { name: 'Community profile fixture' })).toHaveAttribute(
    'href',
    'https://example.com/community',
  )
  await expect(main.getByRole('link', { name: 'Steam', exact: true })).toBeVisible()

  await openWorkspace(page, 'Contacts').click()
  await expect(page).toHaveTitle('Contacts | Portfolio Engine browser fixture')
  await expect(main.getByRole('link', { name: 'LinkedIn', exact: true })).toHaveAttribute('href', 'https://www.linkedin.com/')
  await expect(main.getByRole('link', { name: 'Telegram', exact: true })).toHaveAttribute('href', 'https://telegram.org/')
  await expect(main.getByRole('link', { name: 'Steam', exact: true })).toHaveCount(0)
  await expect(main.getByRole('link', { name: 'Community profile fixture' })).toHaveCount(0)

  const openCv = main.getByRole('link', { name: 'Open CV PDF', exact: true })
  await expect(openCv).toHaveAttribute('href', expectedCv)
  await expect(openCv).toHaveAttribute('target', '_blank')
  await expect(main.locator('a[href$=".pdf"]')).toHaveCount(1)
  await expect(openCv).not.toHaveAttribute('download')
  const response = await request.get(expectedCv)
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toMatch(/^application\/pdf\b/)
  expect((await response.body()).subarray(0, 5).toString('ascii')).toBe('%PDF-')
  await page.goBack()
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Around the web')
  await expect(page).toHaveTitle('Around the web | Portfolio Engine browser fixture')
  expect(unexpected).toEqual([])
})

test('centers the authored links and staggers their entrance with platform icons', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('./links/')

  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Around the web', level: 1 })).toBeVisible()
  const stack = main.getByRole('list')
  const rows = stack.getByRole('listitem')
  await expect(rows).toHaveCount(6)
  await expect(stack.getByRole('link')).toHaveText([
    'LinkedIn', 'GitHub', 'Discord', 'Steam', 'Telegram', 'Community profile fixture',
  ])
  const presentation = await rows.evaluateAll((items) => items.map((row) => {
    const { left, width } = row.getBoundingClientRect()
    const icon = row.querySelector('.platform-mark')
    return {
      center: left + width / 2,
      viewportCenter: document.documentElement.clientWidth / 2,
      delay: Number.parseFloat(getComputedStyle(row).animationDelay),
      mask: icon ? getComputedStyle(icon, '::before').maskImage : '',
    }
  }))
  const firstDelay = presentation[0]?.delay ?? 0
  expect(firstDelay).toBeGreaterThan(0)
  expect(new Set(presentation.map(({ mask }) => mask)).size).toBe(6)
  for (const [index, row] of presentation.entries()) {
    expect(row.mask).toMatch(/^url\(/)
    expect(row.center).toBeCloseTo(row.viewportCenter, 0)
    expect(row.delay).toBeCloseTo(firstDelay + index * 0.078)
  }

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(rows.first()).toHaveCSS('animation-name', 'none')
  await expect(rows.last()).toHaveCSS('opacity', '1')
})

test('staggers the identity and four contact tiles on a direct visit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('./contacts/')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Fixture Portfolio', level: 1 })).toBeVisible()
  const items = main.locator('.contact-entrance')
  await expect(items).toHaveCount(6)
  const timings = await items.evaluateAll((elements) => elements.map((element) => {
    const { animationDelay, animationName } = getComputedStyle(element)
    return { delay: Number.parseFloat(animationDelay), name: animationName }
  }))
  expect(timings.map(({ delay }) => delay)).toEqual([0, 0.07, 0.14, 0.21, 0.28, 0.35])
  expect(timings.every(({ name }) => name.includes('contact-arrive'))).toBe(true)
  const tiles = main.getByRole('link')
  await expect(tiles).toHaveCount(4)
  for (const [index, name] of ['Email ' + emailAddress, 'LinkedIn', 'Telegram', 'Open CV PDF'].entries()) {
    await expect(tiles.nth(index)).toHaveAccessibleName(name)
    await expect(tiles.nth(index)).toHaveCSS('text-decoration-line', 'none')
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(items.last()).toHaveCSS('animation-name', 'none')
  await expect(items.last()).toHaveCSS('opacity', '1')
})

test('keeps the Overview and directories in bounds at mobile, 4:3 and ultrawide sizes', async ({
  page,
}) => {
  const sizes = [
    [320, 568],
    [390, 844],
    [844, 390],
    [1024, 768],
    [1920, 1080],
    [3440, 1440],
    [5120, 1440],
  ] as const
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')

  for (const [workspace, title] of testedWorkspaces) {
    if (workspace !== 'Overview') await openWorkspace(page, workspace).click()
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText(title)
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await checkReflow(page)
    }
    await page.setViewportSize({ width: 320, height: 568 })
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    await checkReflow(page)
    await page.evaluate(() => {
      document.documentElement.style.removeProperty('font-size')
    })
  }
})

test('has no serious or critical automated accessibility violations on the three workspaces', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  for (const [workspace, title] of testedWorkspaces) {
    if (workspace !== 'Overview') await openWorkspace(page, workspace).click()
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText(title)
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(
      result.violations.filter(({ impact }) => impact === 'critical' || impact === 'serious'),
    ).toEqual([])
  }
})

test.describe('portrait touch directory journey', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('uses the touch workspace links and reaches the local CV action', async ({ page }) => {
    await page.goto('./')
    await openWorkspace(page, 'Links').tap()
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Around the web')
    await openWorkspace(page, 'Contacts').tap()
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Open CV PDF', exact: true }),
    ).toBeVisible()
  })
})

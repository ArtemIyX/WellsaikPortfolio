import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const emailAddress = 'fixture@example.com'
const expectedCv = '/portfolio-engine/media/profile/fixture-cv.pdf'
const testedWorkspaces = [
  ['Overview', 'Fixture Portfolio'],
  ['Links', 'Links'],
  ['Contacts', 'Contacts'],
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

  await main.getByRole('link', { name: 'Fixture renderer', exact: true }).click()
  await expect(heading).toHaveText('Fixture renderer')
  await expect(heading).toBeFocused()
  await page.goBack()
  await expect(heading).toHaveText('Fixture Portfolio')

  await openWorkspace(page, 'Contacts').click()
  await expect(heading).toHaveText('Contacts')
  await expect(page).toHaveURL(/\/portfolio-engine\/contacts\/$/)
  await expect(page).toHaveTitle('Contacts | Portfolio Engine browser fixture')
  await expect(main.getByRole('link', { name: emailAddress, exact: true })).toHaveAttribute(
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
  await expect(page).toHaveTitle('Links | Portfolio Engine browser fixture')
  await expect(main.getByRole('heading', { name: 'Community' })).toBeVisible()
  await expect(main.getByRole('heading', { name: 'Empty group' })).toHaveCount(0)
  await expect(main.getByRole('link', { name: 'Community profile fixture' })).toHaveAttribute(
    'href',
    'https://example.com/community',
  )
  await expect(main.getByRole('link', { name: 'Professional profile fixture' })).toHaveCount(0)

  await openWorkspace(page, 'Contacts').click()
  await expect(page).toHaveTitle('Contacts | Portfolio Engine browser fixture')
  await expect(main.getByRole('link', { name: 'Professional profile fixture' })).toHaveAttribute(
    'href',
    'https://example.com/profile',
  )
  await expect(main.getByRole('link', { name: 'Community profile fixture' })).toHaveCount(0)

  const openCv = main.getByRole('link', { name: 'Open CV', exact: true })
  const downloadCv = main.getByRole('link', { name: 'Download CV', exact: true })
  await expect(openCv).toHaveAttribute('href', expectedCv)
  await expect(downloadCv).toHaveAttribute('href', expectedCv)
  await expect(downloadCv).toHaveAttribute('download', '')
  const response = await request.get(expectedCv)
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toMatch(/^application\/pdf\b/)
  expect((await response.body()).subarray(0, 5).toString('ascii')).toBe('%PDF-')
  const download = page.waitForEvent('download')
  await downloadCv.click()
  expect((await download).suggestedFilename()).toBe('fixture-cv.pdf')

  await page.goBack()
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Links')
  await expect(page).toHaveTitle('Links | Portfolio Engine browser fixture')
  expect(unexpected).toEqual([])
})

test('copies professional email only after release and selects manual copy on clipboard denial', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let finish: ((success: boolean) => void) | undefined
    window.addEventListener('fixture-clipboard-release', () => {
      finish?.(true)
      finish = undefined
    })
    window.addEventListener('fixture-clipboard-deny', () => {
      finish?.(false)
      finish = undefined
    })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText(value: string) {
          document.documentElement.dataset.fixtureClipboard = value
          return new Promise<void>((resolve, reject) => {
            finish = (success) =>
              success ? resolve() : reject(new Error('Fixture clipboard denial'))
          })
        },
      },
    })
  })

  await page.goto('./')
  await openWorkspace(page, 'Contacts').click()
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Contacts', level: 1 })).toBeFocused()
  const copy = main.getByRole('button', { name: 'Copy email', exact: true })
  await copy.focus()
  await expect(copy).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-fixture-clipboard', emailAddress)
  await expect(copy).toHaveAttribute('aria-busy', 'true')
  await expect(main.getByText('Email copied.', { exact: true })).toHaveCount(0)

  await page.evaluate(() => window.dispatchEvent(new Event('fixture-clipboard-release')))
  await expect(main.getByRole('status')).toHaveText('Email copied.')
  await expect(copy).not.toHaveAttribute('aria-busy', 'true')

  await copy.click()
  await expect(copy).toHaveAttribute('aria-busy', 'true')
  await page.evaluate(() => window.dispatchEvent(new Event('fixture-clipboard-deny')))
  await expect(main.getByRole('status')).toContainText('Clipboard access unavailable.')
  await expect(main.getByRole('status')).not.toContainText('Email copied.')
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(emailAddress)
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
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Links')
    await openWorkspace(page, 'Contacts').tap()
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Open CV', exact: true }),
    ).toBeVisible()
  })
})

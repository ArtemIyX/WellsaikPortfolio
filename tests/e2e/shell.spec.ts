import { expect, test } from '@playwright/test'

for (const { layout, width, height } of [
  { layout: 'desktop', width: 1280, height: 720 },
  { layout: 'portrait', width: 390, height: 844 },
]) {
  test(`places the footer after the scrollable content on ${layout}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fixture Portfolio')

    const footer = page.getByRole('contentinfo')
    await expect(footer).toBeAttached()
    await expect(footer).not.toBeInViewport()
    const scroller = page.locator(layout === 'desktop' ? '.workspace-scroll' : 'html')
    await expect(scroller).toHaveCSS('scrollbar-width', 'none')
    await page.getByRole('main').focus()
    await page.keyboard.press('End')
    await expect(footer).toBeInViewport({ ratio: 0.99 })

    if (layout === 'desktop') {
      await expect(page.getByRole('banner')).toBeInViewport()
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
    } else {
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
    }
  })

  test(`aligns and crossfades the Career and Projects titles on ${layout}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('./career/')
    const main = page.getByRole('main')
    const heading = main.getByRole('heading', { level: 1 })
    const workspaces = page.getByRole('navigation', { name: 'Workspaces' })
    await expect(heading).toHaveText('Career')
    await page.evaluate(() => document.fonts.ready)
    const previous = main.locator('.work-title-previous')
    const current = main.locator('.work-title-current')
    await expect(previous).toHaveCount(0)
    const titleLayout = () => heading.evaluate((element) => {
      const { x, y, height } = element.getBoundingClientRect()
      const { fontSize, fontWeight, letterSpacing } = getComputedStyle(element)
      return { x, y, height, fontSize, fontWeight, letterSpacing }
    })
    const before = await titleLayout()

    await page.addStyleTag({ content: `
      .work-title-previous, .work-title-current { animation-duration: 800ms !important; }
    ` })
    for (const [from, to] of [['Career', 'Projects'], ['Projects', 'Career']] as const) {
      await workspaces.getByRole('link', { name: to, exact: true }).click()
      await expect(main.getByRole('heading', { name: to, exact: true, level: 1 })).toBeFocused()
      await expect(heading).toHaveText(to)
      await expect(previous).toHaveAttribute('aria-hidden', 'true')
      await expect(previous).toHaveAttribute('data-title', from)
      await expect.poll(() => heading.evaluate((element) => {
        const labels = element.querySelectorAll('span')
        return labels.length === 2 && [...labels].every((label) => {
          const opacity = Number(getComputedStyle(label).opacity)
          return opacity > 0 && opacity < 1
        })
      })).toBe(true)
      await expect.poll(titleLayout).toEqual(before)
    }
    await expect(current).toHaveCSS('opacity', '1')
    await expect(previous).toHaveCSS('opacity', '0')

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await workspaces.getByRole('link', { name: 'Projects', exact: true }).click()
    await expect(heading).toHaveText('Projects')
    await expect(current).toHaveCSS('animation-name', 'none')
    await expect(previous).toHaveCSS('display', 'none')
    await expect.poll(titleLayout).toEqual(before)
  })

  test(`keeps shell navigation mounted while opening and returning from documents on ${layout}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('./')
    const workspaces = page.getByRole('navigation', { name: 'Workspaces' })

    await expect(page.getByRole('main')).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fixture Portfolio')
    await expect(workspaces.getByRole('link')).toHaveCount(5)
    await page.getByRole('link', { name: 'Skip to content' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()

    await workspaces.getByRole('link', { name: 'Projects' }).click()
    const list = page.getByRole('main')
    await expect(list.getByRole('heading', { level: 1, name: 'Projects' })).toBeFocused()
    const project = list.getByRole('link', { name: 'Fixture renderer', exact: true })
    const projectTitle = await project.innerText()
    await project.focus()
    await page.keyboard.press('Enter')

    const projectHeading = list.getByRole('heading', { level: 1 })
    await expect(projectHeading).toHaveText(projectTitle)
    await expect(projectHeading).toBeFocused()
    await expect(workspaces.getByRole('link', { name: 'Projects' })).toHaveAttribute('aria-current', 'page')
    const documents = page.getByRole('navigation', { name: 'Open documents' })
    await expect(documents.getByRole('button', { name: 'Close ' + projectTitle })).toBeVisible()

    await list.getByRole('link', { name: 'Back to projects' }).click()
    await expect(list.getByRole('link', { name: projectTitle })).toBeFocused()
    await documents.getByRole('button', { name: 'Close ' + projectTitle }).click()
    await expect(documents).toHaveCount(0)

    await workspaces.getByRole('link', { name: 'Links', exact: true }).click()
    await expect(list.getByRole('heading', { level: 1 })).toHaveText('Around the web')
    await workspaces.getByRole('link', { name: 'Contacts' }).click()
    await expect(list.getByRole('heading', { level: 1 })).toHaveText('Fixture Portfolio')
    await expect(list.getByRole('link', { name: 'Open CV PDF' })).toHaveAttribute('target', '_blank')
  })
}

test('omits project search from the shared shell and its keyboard shortcut', async ({ page }) => {
  await page.goto('./')
  const heading = page.getByRole('heading', { name: 'Fixture Portfolio', level: 1 })
  await expect(heading).toBeVisible()
  await expect(page.getByRole('banner').getByRole('button', { name: 'Search projects' })).toHaveCount(0)
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(heading).toBeVisible()
})

test('fits portrait, desktop and ultrawide layouts without external requests', async ({ page }) => {
  const unexpected: string[] = []
  page.on('request', (request) => {
    if (!request.url().startsWith('http://127.0.0.1:4179/')) unexpected.push(request.url())
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  for (const [width, height] of [
    [320, 568], [390, 844], [844, 390], [1024, 768], [1920, 1080], [3440, 1440], [5120, 1440],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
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
  expect(unexpected).toEqual([])
})

import { expect, test } from '@playwright/test'

for (const { layout, width, height } of [
  { layout: 'desktop', width: 1280, height: 720 },
  { layout: 'portrait', width: 390, height: 844 },
]) {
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
    await expect(list.getByRole('heading', { level: 1 })).toHaveText('Links')
    await workspaces.getByRole('link', { name: 'Contacts' }).click()
    await expect(list.getByRole('heading', { level: 1 })).toHaveText('Contacts')
    await expect(list.getByRole('link', { name: 'Download CV' })).toHaveAttribute('download', '')
  })
}

test('filters projects in the shell dialog and returns focus on dismissal', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const trigger = page.getByRole('button', { name: 'Search projects' })
  await trigger.click()

  const dialog = page.getByRole('dialog', { name: 'Search projects' })
  const field = dialog.getByRole('searchbox')
  await expect(field).toBeFocused()
  await field.fill('xyz-unmatched-portfolio-fixture')
  await expect(dialog.getByRole('status')).toHaveText('0 projects found')
  await field.fill('render')
  await expect(dialog.getByRole('link').first()).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(trigger).toBeFocused()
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

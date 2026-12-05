import { expect, test } from '@playwright/test'

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 810 }]) {
  test(`puts the project stories just below the Overview hero at ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('./')

    const hero = page.getByRole('region', { name: 'Fixture Portfolio' })
    const projects = page.getByRole('region', { name: 'Selected projects' })
    const heading = projects.getByRole('heading', { name: 'Selected projects' })
    await expect(hero).toBeVisible()
    await page.evaluate(async () => { await document.fonts.ready })

    await expect.poll(async () => {
      const heroBox = await hero.boundingBox()
      return heroBox ? Math.abs(heroBox.y + heroBox.height - viewport.height) : Number.POSITIVE_INFINITY
    }).toBeLessThan(3)
    await expect(heading).not.toBeInViewport()

    await page.evaluate(() => {
      const workspace = document.querySelector<HTMLElement>('.workspace-scroll')
      if (workspace && getComputedStyle(workspace).overflowY === 'auto') workspace.scrollBy(0, 48)
      else window.scrollBy(0, 48)
    })
    await expect(heading).toBeInViewport()

    const features = projects.getByRole('article')
    await expect(features).toHaveCount(2)
    const renderer = features.filter({ has: page.getByRole('heading', { name: 'Fixture renderer' }) })
    const visualizer = features.filter({ has: page.getByRole('heading', { name: 'Fixture visualizer' }) })
    await expect(renderer.getByRole('img', { name: 'Two connected rendering passes' })).toBeVisible()
    await expect(visualizer.getByText('A lazy custom presentation fixture.')).toBeVisible()
    await expect(visualizer.locator('figure, img, video')).toHaveCount(0)

    const layout = await projects.evaluate((section) => [...section.querySelectorAll('article')].map((article) => {
      const { left, top, bottom, width } = article.getBoundingClientRect()
      return { left, top, bottom, width, sectionWidth: section.getBoundingClientRect().width }
    }))
    expect(layout[0]?.left).toBe(layout[1]?.left)
    expect(layout[0]?.width).toBe(layout[0]?.sectionWidth)
    expect(layout[1]?.width).toBe(layout[1]?.sectionWidth)
    expect(layout[1]?.top ?? 0).toBeGreaterThan(layout[0]?.bottom ?? 0)

    const career = page.getByRole('region', { name: 'Career history', exact: true })
    const careerLink = career.getByRole('link', { name: 'Career history', exact: true })
    await expect(careerLink).toHaveCSS('opacity', '1')
    await expect(careerLink).toHaveCSS('animation-name', 'none')
    const timeline = career.getByRole('list', { name: 'Career timeline' })
    await expect(timeline.getByText('2019–2023')).toBeVisible()
    await expect(timeline.getByText('2022–Present')).toBeVisible()
    await expect(timeline.locator('.overview-career-dates').last()).toHaveCSS('opacity', '1')
    await expect(career.getByText('Overlapping fixture role · Fixture studio')).toHaveCSS('opacity', '1')
    expect((await career.boundingBox())?.y ?? 0).toBeGreaterThanOrEqual((layout[1]?.bottom ?? 0) - 1)

    await visualizer.getByRole('link', { name: 'View project: Fixture visualizer' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Fixture visualizer' })).toBeFocused()
  })
}

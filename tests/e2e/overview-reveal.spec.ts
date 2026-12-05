import { expect, test, type Locator, type Page } from '@playwright/test'

const projects = (page: Page) => page.getByRole('region', { name: 'Selected projects' })
const story = (page: Page) => page.locator('.project-story')
const cards = (section: Locator) => section.getByRole('article')

async function openReveal(page: Page) {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('./')
  const section = projects(page)
  await expect(story(page)).toHaveAttribute('data-scroll-reveal', '')
  await expect(page.locator('.shell')).not.toHaveAttribute('data-opening', 'true')
  await page.evaluate(() => document.fonts.ready)
  return section
}

async function scrollToStage(section: Locator, progress: number) {
  await section.evaluate((section, progress) => {
    const workspace = section.closest<HTMLElement>('.workspace-scroll')
    const stage = section.querySelector<HTMLElement>('.project-stage')
    const header = document.querySelector<HTMLElement>('.shell-header')
    const nested = workspace && getComputedStyle(workspace).overflowY === 'auto' ? workspace : null
    const root = nested ?? document.scrollingElement
    if (!root || !stage) throw new Error('Missing scroll reveal elements')
    const inset = !nested && header && getComputedStyle(header).position === 'sticky' ? header.offsetHeight : 0
    const top = nested?.getBoundingClientRect().top ?? inset
    root.scrollTop += section.getBoundingClientRect().top - top + stage.offsetHeight * progress
  }, progress)
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`hands off from the hero and reverses the project reveal at ${viewport.width} wide`, async ({ page }) => {
    await page.setViewportSize(viewport)
    const section = await openReveal(page)
    const heading = section.getByRole('heading', { name: 'Selected projects' })
    const heroName = page.getByRole('heading', { name: 'Fixture Portfolio', level: 1 })
    const identity = heroName.locator('..')
    const stage = story(page).locator('.project-stage')
    const meter = stage.locator('.project-meter')
    const header = page.getByRole('banner')
    const career = page.getByRole('region', { name: 'Career history', exact: true })
    const careerHeading = career.getByRole('heading', { name: 'Career history', exact: true })
    const role = career.getByText('Overlapping fixture role · Fixture studio')
    const milestones = career.getByRole('list', { name: 'Career timeline' }).getByRole('listitem')
    const firstMilestone = milestones.first().locator('.overview-career-dates')
    const lastMilestone = milestones.last().locator('.overview-career-dates')
    const lastRail = milestones.last().locator('.overview-career-rail')
    const lastFill = () => lastRail.evaluate((rail) =>
      Number.parseFloat(getComputedStyle(rail, '::before').scale),
    )
    await expect(careerHeading).toHaveCSS('opacity', '0')
    await expect(firstMilestone).toHaveCSS('opacity', '0')
    await expect(heading).toHaveCSS('opacity', '0')
    await expect(identity).toHaveCSS('opacity', '1')
    const heroStart = await heroName.boundingBox()
    const headingStart = await heading.boundingBox()
    const headerTop = (await header.boundingBox())?.y ?? 0

    await scrollToStage(story(page), 0.36)
    await expect(heading).not.toHaveCSS('opacity', '0')
    await expect(identity).not.toHaveCSS('opacity', '1')
    const heroDuring = await heroName.boundingBox()
    const headingDuring = await heading.boundingBox()
    expect(heroDuring?.y).toBeLessThan(heroStart?.y ?? 0)
    expect(heroDuring?.width).toBeLessThan(heroStart?.width ?? 0)
    expect(headingDuring?.y).toBeLessThan(headingStart?.y ?? 0)
    expect(headingDuring?.width).toBeGreaterThan(headingStart?.width ?? 0)
    expect(headingDuring?.x).toBeCloseTo(heroStart?.x ?? 0)
    expect((await header.boundingBox())?.y).toBeCloseTo(headerTop)
    const pinned = await stage.boundingBox()
    const gap = (headingDuring?.y ?? 0) - ((heroDuring?.y ?? 0) + (heroDuring?.height ?? 0))
    expect(gap).toBeGreaterThanOrEqual(0)
    expect(gap).toBeLessThan((pinned?.height ?? 0) * 0.15)
    const pinnedTop = pinned?.y ?? 0

    await scrollToStage(story(page), 0.65)
    await expect(identity).toHaveCSS('opacity', '0')
    await expect(heading).toHaveCSS('opacity', '1')
    const large = await heading.boundingBox()

    await scrollToStage(story(page), 0.93)
    const first = cards(section).first()
    const firstImage = first.locator('.feature-image')
    const firstTitle = first.getByRole('heading')
    await expect(firstImage).not.toHaveCSS('opacity', '0')
    const imageOpacity = await firstImage.evaluate((element) => getComputedStyle(element).opacity)
    await expect(firstTitle).toHaveCSS('opacity', imageOpacity)
    await expect(first.locator('.feature-summary')).toHaveCSS('opacity', '0')
    const compact = await heading.boundingBox()
    expect(compact?.width).toBeLessThan((large?.width ?? 0) * 0.5)
    expect(compact?.x).toBeCloseTo(large?.x ?? 0)
    expect(Math.abs(((await stage.boundingBox())?.y ?? 0) - pinnedTop)).toBeLessThan(1.5)

    await scrollToStage(story(page), 0)
    await expect(identity).toHaveCSS('opacity', '1')
    await expect(heading).toHaveCSS('opacity', '0')
    expect((await heroName.boundingBox())?.width).toBeCloseTo(heroStart?.width ?? 0)
    await expect(first.locator('.feature-image')).toHaveCSS('opacity', '0')

    await scrollToStage(story(page), 1.34)
    await expect(heading).toHaveCSS('opacity', '0')
    await expect(first.getByRole('heading')).toHaveCSS('opacity', '1')
    await expect(first.locator('.feature-summary')).toHaveCSS('opacity', '1')
    await expect(first.getByRole('link', { name: 'View project: Fixture renderer' })).toHaveCSS('opacity', '1')
    await expect(cards(section).last().getByRole('heading')).toHaveCSS('opacity', '0')

    const settledY = async () => (await first.boundingBox())?.y ?? 0
    const firstBeforeReading = await settledY()
    await scrollToStage(story(page), 1.64)
    await expect.poll(settledY).toBeLessThan(firstBeforeReading - 3)
    await expect(first).toHaveCSS('opacity', '1')

    const firstAtRest = await first.boundingBox()
    await scrollToStage(story(page), 2.07)
    await expect(first).not.toHaveCSS('opacity', '1')
    expect((await first.boundingBox())?.y).toBeLessThan((firstAtRest?.y ?? 0) - 16)
    await expect(cards(section).last().getByRole('heading')).toHaveCSS('opacity', '0')

    await scrollToStage(story(page), 2.77)
    await expect(first).toHaveCSS('opacity', '0')
    await expect(cards(section).last().locator('.feature-summary')).toHaveCSS('opacity', '1')
    await expect(cards(section).last().getByRole('heading')).toBeInViewport()

    await expect(careerHeading).toHaveCSS('opacity', '0')

    await scrollToStage(story(page), 3.24)
    await expect(cards(section).last()).toHaveCSS('opacity', '0')
    await expect(careerHeading).not.toHaveCSS('opacity', '0')
    await expect(careerHeading).not.toHaveCSS('opacity', '1')
    await expect(role).toHaveCSS('opacity', '0')

    expect(await lastFill()).toBe(0)

    await scrollToStage(story(page), 3.65)
    await expect(careerHeading).toHaveCSS('opacity', '1')
    await expect(careerHeading).toBeInViewport()
    await expect(role).toHaveCSS('opacity', '1')
    await expect(role).toBeInViewport()
    await expect(firstMilestone).toHaveCSS('opacity', '0')

    await scrollToStage(story(page), 3.825)
    await expect(firstMilestone).toHaveCSS('opacity', '1')
    await expect(lastMilestone).toHaveCSS('opacity', '0')
    const partialFill = await lastFill()
    expect(partialFill).toBeGreaterThan(0)
    expect(partialFill).toBeLessThan(0.5)

    await scrollToStage(story(page), 4.12)
    await expect(lastMilestone).toHaveCSS('opacity', '1')
    await expect(lastMilestone).toBeInViewport()
    expect(await lastFill()).toBe(1)
    const rail = await milestones.first().locator('.overview-career-rail').boundingBox()
    expect(rail).not.toBeNull()
    expect((await firstMilestone.boundingBox())?.y).toBeLessThan(rail?.y ?? 0)
    expect((await lastMilestone.boundingBox())?.y).toBeGreaterThan(rail?.y ?? 0)

    const careerY = async () => (await careerHeading.boundingBox())?.y ?? 0
    const careerBeforeRelease = await careerY()
    await scrollToStage(story(page), 4.2)
    await expect.poll(careerY).toBeLessThan(careerBeforeRelease - 1)
    await expect(meter).toHaveCSS('opacity', '0')
    await expect(lastMilestone).toHaveCSS('opacity', '1')

    await scrollToStage(story(page), 3.825)
    await expect(meter).toHaveCSS('opacity', '1')
    await expect(firstMilestone).toHaveCSS('opacity', '1')
    await expect(lastMilestone).toHaveCSS('opacity', '0')

    await scrollToStage(story(page), 2.77)
    await expect(careerHeading).toHaveCSS('opacity', '0')
    await expect(role).toHaveCSS('opacity', '0')
    await expect(cards(section).last()).toHaveCSS('opacity', '1')
  })
}

test('returns from a project to the same stage and restores link focus', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const section = await openReveal(page)
  const project = section.getByRole('link', { name: 'View project: Fixture renderer' })
  await scrollToStage(story(page), 1.77)
  await expect(project).toHaveCSS('opacity', '1')
  await expect(project).toBeInViewport({ ratio: 1 })
  const box = await project.boundingBox()
  if (!box) throw new Error('Missing selected project action')
  const readProgress = () => story(page).evaluate((element) =>
    Number.parseFloat(element.style.getPropertyValue('--reveal-progress')),
  )
  const before = await readProgress()

  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.getByRole('heading', { name: 'Fixture renderer', level: 1 })).toBeFocused()
  await page.goBack()
  await expect(project).toBeFocused()
  await expect(story(page)).toHaveAttribute('data-scroll-reveal', '')
  await expect(project).toHaveCSS('opacity', '1')
  await expect.poll(async () => Math.abs(await readProgress() - before)).toBeLessThan(0.01)
})

test('opens Career from the reveal and restores its link and scroll stage on return', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openReveal(page)
  const heading = page.getByRole('heading', { name: 'Career history', level: 2 })
  const link = heading.getByRole('link', { name: 'Career history', exact: true })
  await scrollToStage(story(page), 3.65)
  await expect(heading).toHaveCSS('opacity', '1')
  await expect(link).toBeInViewport()
  await expect(link).toHaveCSS('text-decoration-line', 'none')
  const title = link.getByText('Career history', { exact: true })
  const restingColor = await link.evaluate((element) => getComputedStyle(element).color)
  await expect(link).toHaveCSS('animation-name', /career-link-idle/)
  await link.hover()
  await expect(link).not.toHaveCSS('color', restingColor)
  await expect(link).toHaveCSS('scale', '1.012')
  await expect(title).toHaveCSS('animation-name', /career-link-breathe/)
  await expect(link).toHaveCSS('text-decoration-line', 'none')
  await page.mouse.move(1, 1)
  await expect(title).toHaveCSS('animation-name', 'none')
  await expect(link).toHaveCSS('translate', 'none')
  await link.hover()
  const readProgress = () => story(page).evaluate((element) =>
    Number.parseFloat(element.style.getPropertyValue('--reveal-progress')),
  )
  const before = await readProgress()

  await page.mouse.down()
  await expect(link).toHaveCSS('scale', '0.98')
  await page.mouse.up()
  await expect(page.getByRole('heading', { name: 'Career', level: 1 })).toBeFocused()
  await page.goBack()
  await expect(link).toBeFocused()
  await expect(heading).toHaveCSS('opacity', '1')
  await expect.poll(async () => Math.abs(await readProgress() - before)).toBeLessThan(0.01)
})

test('makes an unrevealed project reachable when its link receives focus', async ({ page }) => {
  const section = await openReveal(page)
  await scrollToStage(story(page), 0)
  const project = section.getByRole('link', { name: 'View project: Fixture visualizer' })
  await expect(project).toHaveCSS('opacity', '0')
  await project.focus()
  await expect(story(page)).not.toHaveAttribute('data-scroll-reveal', '')
  await expect(project).toBeFocused()
  await expect(project).toBeInViewport()
  await project.press('Enter')
  await expect(page.getByRole('heading', { name: 'Fixture visualizer', level: 1 })).toBeFocused()
})

test('brings the hero controls back when they receive focus after the handoff', async ({ page }) => {
  await openReveal(page)
  const hero = page.getByRole('region', { name: 'Fixture Portfolio' })
  const action = hero.getByRole('link', { name: 'View projects', exact: true })
  await scrollToStage(story(page), 1)
  await expect(hero.locator('.identity')).toHaveCSS('opacity', '0')
  await action.focus()
  await expect(action).toBeFocused()
  await expect(hero.locator('.identity')).toHaveCSS('opacity', '1')
  await expect(action).toBeInViewport()
  await expect(story(page)).toHaveAttribute('data-scroll-reveal', '')
})

test('uses the project list in a short viewport', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto('./')
  const section = projects(page)
  await expect(story(page)).not.toHaveAttribute('data-scroll-reveal', '')
  await expect(cards(section)).toHaveCount(2)
  await expect(cards(section).first().getByRole('heading')).toHaveCSS('opacity', '1')
  await expect(cards(section).last().getByRole('heading')).toHaveCSS('opacity', '1')
})

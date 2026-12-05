import { expect, test, type Page } from '@playwright/test'

const shell = (page: Page) => page.locator('.shell')
const header = (page: Page) => page.getByRole('banner')
const workspace = (page: Page) => page.getByRole('main')

async function freezeOpening(page: Page) {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    const style = document.createElement('style')
    style.textContent = `
      .shell[data-opening] > :is(.shell-header, .shell-tabs, .workspace-scroll),
      [data-opening-overview] .hero .identity > * {
        animation-play-state: paused !important;
      }
    `
    const observer = new MutationObserver(() => {
      if (!document.head) return
      document.head.append(style)
      observer.disconnect()
    })
    observer.observe(document, { childList: true, subtree: true })
  })
}

async function sampleOpening(page: Page, time: number) {
  return shell(page).evaluate((element, time) => {
    const header = element.querySelector<HTMLElement>('.shell-header')
    const content = element.querySelector<HTMLElement>('.workspace-scroll')
    const tabs = element.querySelector<HTMLElement>('.shell-tabs')
    if (!header || !content || !tabs) throw new Error('Missing opening animation layers')

    for (const layer of [header, content, tabs]) {
      const [animation] = layer.getAnimations()
      if (!animation) throw new Error('Missing opening animation for ' + layer.className)
      animation.currentTime = time
    }

    return {
      headerOpacity: Number(getComputedStyle(header).opacity),
      contentOpacity: Number(getComputedStyle(content).opacity),
      tabsOpacity: Number(getComputedStyle(tabs).opacity),
      headerTop: header.getBoundingClientRect().top,
      layout: [header.offsetHeight, content.offsetTop],
    }
  }, time)
}

test('shows the galaxy first, then overlaps the header and content entrances', async ({ page }) => {
  await freezeOpening(page)
  await page.route('**/assets/galaxy.worker-*.js', (route) => route.abort())
  const background = page.waitForResponse((response) =>
    /\/galaxy-fallback-[^/]+\.webp$/.test(new URL(response.url()).pathname),
  )
  await page.goto('./projects/')
  await expect(workspace(page).getByRole('heading', { name: 'Projects', level: 1 })).toBeAttached()
  const image = await background
  expect(image.ok()).toBe(true)
  const preload = page.locator('link[rel="preload"][as="image"]')
  await expect(preload).toHaveCount(1)
  expect(await preload.evaluate((element: HTMLLinkElement) => element.href)).toBe(image.url())
  const fallback = shell(page).locator('[data-galaxy-state] .fallback')
  await expect(fallback).toHaveCSS('opacity', '0.55')
  expect(await fallback.evaluate((element) => getComputedStyle(element).backgroundImage)).toContain(image.url())

  const firstFrame = await sampleOpening(page, 0)
  expect(firstFrame.headerOpacity).toBe(0)
  expect(firstFrame.contentOpacity).toBe(0)
  expect(firstFrame.tabsOpacity).toBe(0)

  const headerOnly = await sampleOpening(page, 140)
  expect(headerOnly.headerOpacity).toBeGreaterThan(0)
  expect(headerOnly.headerOpacity).toBeLessThan(1)
  expect(headerOnly.headerTop).toBeGreaterThan(firstFrame.headerTop)
  expect(headerOnly.contentOpacity).toBe(0)
  expect(headerOnly.layout).toEqual(firstFrame.layout)

  const overlap = await sampleOpening(page, 240)
  expect(overlap.headerOpacity).toBeGreaterThan(headerOnly.headerOpacity)
  expect(overlap.headerOpacity).toBeLessThan(1)
  expect(overlap.contentOpacity).toBeGreaterThan(0)
  expect(overlap.contentOpacity).toBeLessThan(1)
  expect(overlap.tabsOpacity).toBeCloseTo(overlap.contentOpacity)
  expect(overlap.layout).toEqual(firstFrame.layout)

  await shell(page).evaluate((element) => {
    for (const layer of element.querySelectorAll(':scope > :is(.shell-header, .shell-tabs, .workspace-scroll)')) {
      for (const animation of layer.getAnimations()) animation.play()
    }
  })
  await expect(shell(page)).not.toHaveAttribute('data-opening', 'true')
  await expect(header(page)).toHaveCSS('opacity', '1')
  await expect(shell(page).locator('.workspace-scroll')).toHaveCSS('opacity', '1')

  await header(page).getByRole('link', { name: 'Career', exact: true }).click()
  await expect(workspace(page).getByRole('heading', { name: 'Career', level: 1 })).toBeVisible()
  await expect(header(page)).toHaveCSS('animation-name', 'none')
  await expect(shell(page)).not.toHaveAttribute('data-opening', 'true')

  await page.reload()
  await expect(shell(page)).toHaveAttribute('data-opening', 'true')
  expect((await sampleOpening(page, 0)).headerOpacity).toBe(0)
})

const hero = (page: Page) => page.locator('.overview .hero')
const heroParts = ['h1', '.role', '.biography', '.profile-details', '.actions']

function sampleHero(page: Page, time: number) {
  return hero(page).evaluate((element, { selectors, time }) => {
    const parts = selectors.map((selector) => {
      const part = element.querySelector<HTMLElement>(selector)
      const animation = part?.getAnimations()[0]
      if (!part || !animation?.effect) throw new Error('Missing hero animation for ' + selector)
      animation.currentTime = time
      return { part, delay: animation.effect.getTiming().delay }
    })
    return parts.map(({ part, delay }) => ({
      delay,
      opacity: Number(getComputedStyle(part).opacity),
      top: part.getBoundingClientRect().top,
      layout: [part.offsetTop, part.offsetHeight],
    }))
  }, { selectors: heroParts, time })
}

test('reveals the Overview name, role, biography and actions in order', async ({ page }) => {
  await freezeOpening(page)
  await page.goto('./')
  await expect(hero(page).getByRole('heading', { level: 1 })).toBeAttached()
  await page.evaluate(() => document.fonts.ready)
  await expect(shell(page)).toHaveAttribute('data-opening-overview', 'true')
  await expect(shell(page).locator('.workspace-scroll')).toHaveCSS('opacity', '1')
  const firstFrame = await sampleHero(page, 0)
  expect(firstFrame.map(({ delay }) => delay)).toEqual([200, 245, 290, 290, 335])
  expect(firstFrame.map(({ opacity }) => opacity)).toEqual([0, 0, 0, 0, 0])

  for (const [time, visible] of [[225, 1], [265, 2], [315, 4], [375, 5]] as const) {
    const frame = await sampleHero(page, time)
    expect(frame.map(({ opacity }) => opacity > 0)).toEqual(heroParts.map((_, index) => index < visible))
    expect(frame.map(({ layout }) => layout)).toEqual(firstFrame.map(({ layout }) => layout))
  }

  const lateFrame = await sampleHero(page, 395)
  expect(lateFrame[0]?.top).toBeLessThan(firstFrame[0]?.top ?? 0)
  expect(lateFrame[1]?.top).toBe(firstFrame[1]?.top)
  expect(lateFrame[2]?.top).toBe(firstFrame[2]?.top)
  expect(lateFrame[3]?.opacity).toBe(lateFrame[2]?.opacity)
  expect(lateFrame[4]?.top).toBeLessThan(firstFrame[4]?.top ?? 0)
  await expect(hero(page).locator('.actions a')).toHaveCount(3)

  await hero(page).evaluate((element) => {
    for (const animation of element.getAnimations({ subtree: true })) animation.play()
  })
  await expect(shell(page)).not.toHaveAttribute('data-opening', 'true')
  await expect(hero(page).locator('.actions')).toHaveCSS('opacity', '1')
  await header(page).getByRole('link', { name: 'Career', exact: true }).click()
  await expect(workspace(page).getByRole('heading', { name: 'Career', level: 1 })).toBeVisible()
  await header(page).getByRole('link', { name: 'Overview', exact: true }).click()
  await expect(hero(page).locator('.actions')).toHaveCSS('animation-name', 'none')
})

test('shows all the hero groups immediately with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  for (const selector of heroParts) {
    await expect(hero(page).locator(selector)).toHaveCSS('animation-name', 'none')
    await expect(hero(page).locator(selector)).toHaveCSS('opacity', '1')
  }
})

test('shows the header and workspace immediately with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./projects/')
  await expect(shell(page)).not.toHaveAttribute('data-opening', 'true')
  await expect(header(page)).toHaveCSS('opacity', '1')
  await expect(header(page)).toHaveCSS('animation-name', 'none')
  await expect(shell(page).locator('.workspace-scroll')).toHaveCSS('opacity', '1')
  await expect(workspace(page).getByRole('heading', { name: 'Projects', level: 1 })).toBeVisible()
})

test('reveals keyboard controls immediately when focused during the entrance', async ({ page }) => {
  await freezeOpening(page)
  await page.goto('./')
  await expect(header(page)).toHaveCSS('opacity', '0')
  const skip = page.getByRole('link', { name: 'Skip to content' })
  await skip.focus()
  await expect(skip).toBeFocused()
  await expect(header(page)).toHaveCSS('opacity', '1')
  await expect(shell(page)).not.toHaveAttribute('data-opening', 'true')
  await expect(hero(page).locator('.actions')).toHaveCSS('opacity', '1')
  await skip.press('Enter')
  await expect(workspace(page)).toBeFocused()
})

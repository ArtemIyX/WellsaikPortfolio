import { expect, test, type Page } from '@playwright/test'

async function openProjects(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await page.getByRole('navigation', { name: 'Workspaces' }).getByRole('link', { name: 'Projects' }).click()
  await expect(page.getByRole('heading', { name: 'Projects', level: 1 })).toBeFocused()
  await page.getByRole('navigation', { name: 'Project views' }).getByRole('link', { name: 'Explorer' }).click()
}

async function openProject(page: Page, title: string) {
  const main = page.getByRole('main')
  await main.getByRole('link', { name: title, exact: true }).click()
  await expect(main.getByRole('heading', { name: title, level: 1 })).toBeVisible()
  await expect(main.getByRole('heading', { level: 1 })).toHaveCount(1)
  return main
}

test('renders each project presentation and preserves the authored mixed block order', async ({ page }) => {
  await openProjects(page)

  const main = await openProject(page, 'Fixture toolkit')
  await expect(main.getByText('A text-only project fixture.')).toBeVisible()
  await expect(main.locator('img, video')).toHaveCount(0)
  await expect(main.getByRole('button', { name: 'Copy code' })).toHaveCount(0)
  await main.getByRole('link', { name: 'Back to projects' }).click()

  await openProject(page, 'Fixture case study')
  await expect(main.getByText('This fixture verifies independently loaded Markdown documents.')).toBeVisible()
  await expect(main.getByRole('heading', { name: 'Implementation', exact: true })).toBeVisible()
  await main.getByRole('link', { name: 'Back to projects' }).click()

  await openProject(page, 'Fixture visualizer')
  await expect(main.getByRole('heading', { name: 'Visualization fixture' })).toBeVisible()
  await expect(main.getByText('Presentation for Fixture visualizer.')).toBeVisible()
  await main.getByRole('link', { name: 'Back to projects' }).click()

  await openProject(page, 'Fixture renderer')
  await expect(main.getByRole('list', { name: 'Fixture pipeline stages' })).toBeVisible()
  await expect(main.getByText('Fixture renderer pipeline stages')).toBeVisible()
  await expect(main.getByRole('heading', { level: 2 })).toHaveText([
    'Pipeline',
    'Pipeline stages',
    'Pass gallery',
    'Pipeline preview',
    'Example source',
    'Metrics',
    'Contributions',
    'Links',
  ])
  await expect(main.getByText('Pass count from this fictional test diagram.')).toBeVisible()
  await expect(main.getByText('Constructed the fixture pipeline.')).toBeVisible()
  await expect(main.getByRole('link', { name: 'Documentation fixture' })).toHaveAttribute('href', 'https://example.com/fixture')
  await expect(main.getByRole('table')).toHaveCount(1)

  const authoredLink = main.getByRole('link', { name: 'fixture toolkit', exact: true })
  await expect(authoredLink).toHaveAttribute('href', '/portfolio-engine/projects/fixture-toolkit/')
  await authoredLink.click()
  await expect(main.getByRole('heading', { name: 'Fixture toolkit', level: 1 })).toBeVisible()
})

test('opens the project gallery on portrait and returns focus to the invoker', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openProjects(page)
  const main = await openProject(page, 'Fixture renderer')
  const trigger = main.getByRole('button', { name: 'Open image: Two rendering stages' })
  await trigger.click()

  const gallery = main.getByRole('dialog', { name: 'Pass gallery' })
  await expect(gallery.getByRole('img', { name: 'Two rendering stages' })).toHaveAttribute('width', '640')
  await expect(gallery.getByRole('status')).toHaveText('Image 1 of 2')
  await page.keyboard.press('ArrowRight')
  await expect(gallery.getByRole('img', { name: 'Geometry and lighting targets' })).toHaveAttribute('height', '360')
  await expect(gallery.getByRole('status')).toHaveText('Image 2 of 2')
  await gallery.getByRole('button', { name: 'Previous image' }).click()
  await expect(gallery.getByRole('status')).toHaveText('Image 1 of 2')

  await page.keyboard.press('Escape')
  await expect(gallery).not.toBeVisible()
  await expect(trigger).toBeFocused()
})

test('serves the captioned local media and exposes the transcript', async ({ page, request, browserName }) => {
  await openProjects(page)
  const canDecode = await page.evaluate(() => Boolean(
    document.createElement('video').canPlayType('video/webm; codecs="vp8, opus"'),
  ))
  const main = await openProject(page, 'Fixture renderer')
  const clipResponse = await request.get('./media/projects/fixture-renderer/pipeline.webm')
  expect(clipResponse.ok()).toBe(true)
  expect(clipResponse.headers()['content-type']).toContain('video/webm')
  const captionResponse = await request.get('./media/projects/fixture-renderer/pipeline.en.vtt')
  expect(captionResponse.ok()).toBe(true)
  expect(captionResponse.headers()['content-type']).toContain('text/vtt')
  expect(await captionResponse.text()).toContain('The geometry pass prepares data for the lighting pass.')

  await main.getByText('Transcript', { exact: true }).click()
  await expect(main.getByText('The geometry pass prepares data for the lighting pass.', { exact: true })).toBeVisible()

  if (!canDecode) {
    await expect(main.getByText('Video could not load.')).toBeVisible()
    await expect(main.getByRole('button', { name: 'Retry video' })).toBeVisible()
    test.info().annotations.push({ type: 'capability', description: 'WebM decode unavailable, media recovery and transcript verified' })
    return
  }

  const clip = main.locator('video')
  await expect(clip).toHaveAttribute('controls', '')
  await expect(clip).toHaveAttribute('preload', 'metadata')
  await expect(clip).not.toHaveAttribute('autoplay')
  await expect(clip.locator('track')).toHaveAttribute('src', '/portfolio-engine/media/projects/fixture-renderer/pipeline.en.vtt')
  await expect(clip.locator('track')).toHaveAttribute('kind', 'captions')
  await expect(clip).toHaveJSProperty('paused', true)

  // Engine capability hints may overstate what the host's native media backend can decode.
  if (browserName === 'webkit') {
    await clip.evaluate((video: HTMLVideoElement) => {
      video.muted = true
      void video.play().catch(() => undefined)
    })
    const readiness = () => page.evaluate(() => {
      const player = document.querySelector('main video')
      if (player instanceof HTMLVideoElement && player.readyState >= player.HAVE_METADATA) return 'metadata'
      if (document.querySelector('main .video-error')) return 'error'
      return 'pending'
    })
    await expect.poll(readiness, { timeout: 14_000 }).toMatch(/^(metadata|error)$/)

    if (await readiness() === 'error') {
      await expect(main.getByText('Video could not load.')).toBeVisible()
      await expect(main.getByText('The geometry pass prepares data for the lighting pass.', { exact: true })).toBeVisible()
      await main.getByRole('button', { name: 'Retry video' }).click()
      await expect(clip.locator('track')).toHaveAttribute('kind', 'captions')
      test.info().annotations.push({
        type: 'capability',
        description: 'Native metadata unavailable. Verified transcript and bounded media recovery.',
      })
      return
    }
    await clip.evaluate((video: HTMLVideoElement) => video.pause())
  }

  await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.readyState)).toBeGreaterThanOrEqual(1)

  if (browserName === 'chromium') {
    await clip.evaluate((video: HTMLVideoElement) => video.play())
    await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0)
    await clip.evaluate((video: HTMLVideoElement) => video.pause())
  }
})

test('selects code on clipboard denial, then announces a successful write', async ({ page }) => {
  await page.addInitScript(() => {
    let attempts = 0
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        async writeText(value: string) {
          attempts++
          if (attempts === 1) throw new DOMException('Permission denied', 'NotAllowedError')
          document.documentElement.dataset.lastCopied = value
        },
      },
    })
  })

  await openProjects(page)
  const main = await openProject(page, 'Fixture renderer')
  const copy = main.getByRole('button', { name: 'Copy code' })
  const snippet = 'int stage_count() { return 2; }'
  await copy.click()
  await expect(main.getByText('Clipboard access unavailable. Copy the selected code manually.')).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toContain(snippet)
  await copy.click()
  await expect(main.getByText('Code copied.')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-last-copied', new RegExp('stage_count'))
})

test('keeps project documents bounded with no unsolicited external requests across viewports', async ({ page }) => {
  const external: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== 'http://127.0.0.1:4179') external.push(request.url())
  })
  await openProjects(page)
  const main = await openProject(page, 'Fixture renderer')
  await expect(main.getByRole('heading', { name: 'Example source' })).toBeVisible()

  for (const [width, height] of [
    [390, 844], [1024, 768], [1920, 1080], [3440, 1440], [5120, 1440],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect.poll(() => page.evaluate(() => {
      const root = document.documentElement
      const content = document.querySelector('main')
      return root.scrollWidth <= root.clientWidth + 1 &&
        content !== null && content.scrollWidth <= content.clientWidth + 1
    })).toBe(true)
  }

  expect(external).toEqual([])
})

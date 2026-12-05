import { expect, test } from '@playwright/test'

const base = '/portfolio-engine/'
const publicRoot = 'https://fixture.example.com' + base
const siteName = 'Portfolio Engine browser fixture'
const routes = [
  ['', 'Fixture Portfolio'],
  ['career/', 'Career'],
  ['projects/', 'Projects'],
  ['links/', 'Around the web'],
  ['contacts/', 'Contacts'],
  ['projects/fixture-case-study/', 'Fixture case study'],
  ['projects/fixture-renderer/', 'Fixture renderer'],
  ['projects/fixture-toolkit/', 'Fixture toolkit'],
  ['projects/fixture-visualizer/', 'Fixture visualizer'],
  ['career/studios/fixture-studio/', 'Fixture studio'],
  ['career/studios/fixture-undated-studio/', 'Fixture studio with undated work'],
  ['career/studios/fixture-standalone-studio/', 'Standalone fixture studio'],
] as const

test.describe('standalone static source', () => {
  test.use({ javaScriptEnabled: false })

  test('serves every known route with its own usable content and crawler metadata', async ({ page }) => {
    for (const [path, heading] of routes) {
      await test.step(heading, async () => {
        const response = await page.goto(base + path)
        expect(response?.status()).toBe(200)
        expect(response?.headers()['content-type']).toContain('text/html')
        await expect(page.getByRole('main').getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible()
        await expect(page.getByRole('main').getByRole('link', { name: 'Projects', exact: true })).toHaveAttribute(
          'href', base + 'projects/',
        )

        const title = path ? `${heading} | ${siteName}` : siteName
        await expect(page).toHaveTitle(title)
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', publicRoot + path)
        await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S/)
        await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title)
        await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', publicRoot + path)
        const description = await page.locator('meta[name="description"]').getAttribute('content')
        await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', description ?? '')
        await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute('content', title)
        await expect(page.locator('meta[property="og:image"], meta[name="twitter:image"]')).toHaveCount(0)
        await expect(page.locator('script[type="module"][src]')).toHaveAttribute('src', /^\/portfolio-engine\/assets\/.+\.js$/)
      })
    }
  })

  test('returns an HTTP 404 page with native navigation under the mounted base', async ({ page }) => {
    const response = await page.goto(base + 'projects/not-a-known-project/')
    expect(response?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Overview', exact: true })).toHaveAttribute('href', base)
    await expect(page.getByRole('link', { name: 'Projects', exact: true })).toHaveAttribute('href', base + 'projects/')
    await expect(page.locator('script')).toHaveCount(0)
    const home = page.waitForResponse((response) =>
      response.request().isNavigationRequest() && new URL(response.url()).pathname === base,
    )
    await page.getByRole('link', { name: 'Overview', exact: true }).click()
    expect((await home).status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: 'Fixture Portfolio' })).toBeVisible()
  })
})

test('loads deep Vue routes on a real HTTP visit and reload', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [path, heading] of routes.slice(5)) {
    const response = await page.goto(base + path)
    expect(response?.status()).toBe(200)
    const documentHeading = page.getByRole('main').getByRole('heading', { level: 1, name: heading, exact: true })
    await expect(documentHeading).toBeVisible()
    const refreshed = await page.reload()
    expect(refreshed?.status()).toBe(200)
    await expect(documentHeading).toBeVisible()
    await expect(page).toHaveTitle(`${heading} | ${siteName}`)
  }
})

test('redirects directory variants and publishes the exact sitemap routes', async ({ request }) => {
  const slash = await request.get(base + 'projects?view=explorer&tech=cpp', { maxRedirects: 0 })
  expect(slash.status()).toBe(308)
  expect(slash.headers()['location']).toBe(base + 'projects/?view=explorer&tech=cpp')
  const siteRoot = await request.get(base.slice(0, -1) + '?q=sample', { maxRedirects: 0 })
  expect(siteRoot.status()).toBe(308)
  expect(siteRoot.headers()['location']).toBe(base + '?q=sample')

  const sitemap = await request.get(base + 'sitemap.xml')
  expect(sitemap.status()).toBe(200)
  expect(sitemap.headers()['content-type']).toBe('application/xml')
  const locations = Array.from((await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g), (match) => match[1])
  expect(locations.sort()).toEqual(routes.map(([path]) => publicRoot + path).sort())
  expect((await request.get('/projects/fixture-renderer/')).status()).toBe(404)
})

test('serves real PDF and WebM byte ranges and validates HEAD headers', async ({ request }) => {
  for (const [path, mime, signature] of [
    ['media/profile/fixture-cv.pdf', 'application/pdf', '255044462d'],
    ['media/projects/fixture-renderer/pipeline.webm', 'video/webm', '1a45dfa3'],
  ] as const) {
    const url = base + path
    const head = await request.head(url)
    expect(head.status()).toBe(200)
    expect(head.headers()['content-type']).toBe(mime)
    expect(head.headers()['accept-ranges']).toBe('bytes')
    expect((await head.body()).length).toBe(0)
    const size = Number(head.headers()['content-length'])
    const end = signature.length / 2 - 1
    expect(size).toBeGreaterThan(end)

    const partial = await request.get(url, { headers: { Range: `bytes=0-${end}` } })
    expect(partial.status()).toBe(206)
    expect(partial.headers()['content-range']).toBe(`bytes 0-${end}/${size}`)
    expect(partial.headers()['content-type']).toBe(mime)
    expect((await partial.body()).toString('hex')).toBe(signature)
  }
})

import { expect, test } from '@playwright/test'

test('mounts Vue using local scripts under the nested repository base', async ({ page }) => {
  const scriptResponses: { url: string; status: number }[] = []
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script') {
      scriptResponses.push({ url: response.url(), status: response.status() })
    }
  })

  const response = await page.goto('./')

  expect(response?.status()).toBe(200)
  await expect(page.locator('#app')).toHaveAttribute('data-v-app', '')
  expect(scriptResponses.length).toBeGreaterThan(0)
  for (const script of scriptResponses) {
    expect(script.url).toMatch(/^http:\/\/127\.0\.0\.1:4179\/portfolio-engine\/assets\//)
    expect(script.status).toBe(200)
  }
})

test('returns HTTP 404 for missing routes without an SPA rewrite', async ({ request }) => {
  const response = await request.get('./unknown-path/')

  expect(response.status()).toBe(404)
})

test('serves byte ranges for local media under the repository base', async ({ request }) => {
  const response = await request.get('./media/profile/fixture-cv.pdf', {
    headers: { Range: 'bytes=0-4' },
  })

  expect(response.status()).toBe(206)
  expect(response.headers()['content-range']).toMatch(/^bytes 0-4\/\d+$/)
  expect((await response.body()).toString('ascii')).toBe('%PDF-')
})

import { createMemoryHistory } from 'vue-router'
import { afterEach, expect, it } from 'vitest'
import type { RouteMetadata } from '@/domain/content/catalog-types'
import { routeHeadAttribute } from '@/domain/content/route-head'
import { createPortfolioRouter } from '@/router'

const base = 'https://portfolio.example/portfolio-engine/'
const metadata: RouteMetadata[] = [
  {
    path: '/',
    title: 'Overview & work',
    description: 'Profile with <approved> notes.',
    canonical: base,
    imageUrl: base + 'media/share.webp',
    imageAlt: 'An “approved” sample.',
  },
  {
    path: '/links/',
    title: 'Links & profiles',
    description: 'Find my published work.',
    canonical: base + 'links/',
  },
]

const attribute = `[${routeHeadAttribute}]`

afterEach(() => {
  for (const element of document.head.querySelectorAll(attribute)) element.remove()
  document.title = ''
})

it('updates static route head entries through known navigation and the client 404', async () => {
  const history = createMemoryHistory('/portfolio-engine/')
  const router = createPortfolioRouter(history, undefined, metadata)
  const charset = document.createElement('meta')
  charset.setAttribute('charset', 'utf-8')
  document.head.append(charset)

  try {
    await router.push('/')
    expect(document.title).toBe('Overview & work')
    const canonical = document.head.querySelector('link[rel="canonical"]')
    expect(canonical?.getAttribute('href')).toBe(base)
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute('content'))
      .toBe('Profile with <approved> notes.')
    expect(document.head.querySelector('meta[property="og:image:alt"]')?.getAttribute('content'))
      .toBe('An “approved” sample.')
    expect(document.head.querySelector('meta[name="twitter:card"]')?.getAttribute('content'))
      .toBe('summary_large_image')

    await router.push('/?preview=1')
    expect(document.head.querySelector('link[rel="canonical"]')).toBe(canonical)

    await router.push('/links/')
    expect(document.title).toBe('Links & profiles')
    expect(document.head.querySelector('meta[property="og:url"]')?.getAttribute('content'))
      .toBe(base + 'links/')
    expect(document.head.querySelector('meta[name="twitter:card"]')?.getAttribute('content'))
      .toBe('summary')
    expect(document.head.querySelector('meta[property="og:image"]')).toBeNull()
    expect(document.head.querySelector('meta[name="twitter:image:alt"]')).toBeNull()
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1)

    await router.push('/unknown-route/')
    expect(document.title).toMatch(/^Page not found/)
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull()
    expect(document.head.querySelector('meta[name="description"]')).toBeNull()
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex')

    await router.push('/')
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull()
    expect(charset.isConnected).toBe(true)
  } finally {
    charset.remove()
    history.destroy()
  }
})

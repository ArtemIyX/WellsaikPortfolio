import type { RouteMetadata } from './catalog-types'

export const routeHeadAttribute = 'data-portfolio-route-head'

export interface RouteHeadEntry {
  element: 'meta' | 'link'
  attributes: Readonly<Record<string, string>>
}

function meta(name: string, content: string): RouteHeadEntry {
  return { element: 'meta', attributes: { name, content } }
}

function openGraph(property: string, content: string): RouteHeadEntry {
  return { element: 'meta', attributes: { property, content } }
}

export function routeHeadEntries(metadata: RouteMetadata | undefined): readonly RouteHeadEntry[] {
  if (!metadata) return [meta('robots', 'noindex')]

  const { title, description, canonical, imageUrl, imageAlt } = metadata
  const entries = [
    meta('description', description),
    { element: 'link' as const, attributes: { rel: 'canonical', href: canonical } },
    openGraph('og:type', 'website'),
    openGraph('og:title', title),
    openGraph('og:description', description),
    openGraph('og:url', canonical),
    meta('twitter:card', imageUrl ? 'summary_large_image' : 'summary'),
    meta('twitter:title', title),
    meta('twitter:description', description),
  ]

  if (imageUrl) {
    entries.push(openGraph('og:image', imageUrl), meta('twitter:image', imageUrl))
    if (imageAlt) {
      entries.push(openGraph('og:image:alt', imageAlt), meta('twitter:image:alt', imageAlt))
    }
  }

  return entries
}

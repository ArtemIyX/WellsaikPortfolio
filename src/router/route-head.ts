import type { RouteMetadata } from '@/domain/content/catalog-types'
import { routeHeadAttribute, routeHeadEntries } from '@/domain/content/route-head'

export function updateRouteHead(
  target: Document,
  metadata: RouteMetadata | undefined,
  notFoundTitle: string,
) {
  target.title = metadata?.title ?? notFoundTitle

  const head = target.head
  for (const element of head.querySelectorAll(`[${routeHeadAttribute}]`)) element.remove()

  const entries = target.createDocumentFragment()
  for (const { element, attributes } of routeHeadEntries(metadata)) {
    const tag = target.createElement(element)
    tag.setAttribute(routeHeadAttribute, '')
    for (const [name, value] of Object.entries(attributes)) tag.setAttribute(name, value)
    entries.append(tag)
  }
  head.append(entries)
}

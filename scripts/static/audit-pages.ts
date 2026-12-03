import { JSDOM } from 'jsdom'
import { SaxesParser } from 'saxes'
import type { RouteMetadata } from '../../src/domain/content/catalog-types'
import { routeHeadAttribute, routeHeadEntries } from '../../src/domain/content/route-head'
import { cssResources } from './audit-resources'

type Report = (message: string) => void
type CheckUrl = (url: string, kind: string, inline?: boolean) => void

function metadataKey(element: Element) {
  if (element.localName === 'link' && element.getAttribute('rel')?.toLowerCase().split(/\s+/).includes('canonical')) {
    return 'canonical'
  }
  if (element.localName !== 'meta') return undefined
  const name = element.getAttribute('name')?.toLowerCase()
  if (name === 'description' || name === 'robots' || name?.startsWith('twitter:')) return name
  const property = element.getAttribute('property')?.toLowerCase()
  if (property?.startsWith('og:')) return property
  return undefined
}

function checkHead(document: Document, metadata: RouteMetadata | undefined, report: Report) {
  const title = document.querySelectorAll('title')
  if (title.length !== 1 || !title[0]?.textContent?.trim() ||
    (metadata && title[0].textContent !== metadata.title)) {
    report('Expected exactly one title matching the static route')
  }

  const managed = Array.from(document.querySelectorAll('meta, link'))
    .filter((element) => metadataKey(element) || element.hasAttribute(routeHeadAttribute))
  for (const { element, attributes } of routeHeadEntries(metadata)) {
    const key = attributes.name ?? attributes.property ?? attributes.rel
    const matches = managed.filter((candidate) => metadataKey(candidate) === key)
    const match = matches[0]
    if (matches.length !== 1 || !match || match.localName !== element ||
        match.parentElement !== document.head || !match.hasAttribute(routeHeadAttribute) ||
        Object.entries(attributes).some(([name, value]) => match.getAttribute(name) !== value)) {
      report('Missing, duplicate, or incorrect metadata: ' + key)
      continue
    }
    managed.splice(managed.indexOf(match), 1)
  }

  if (managed.length) {
    report('Unexpected route metadata: ' + managed.map((element) => metadataKey(element) ?? element.localName).join(', '))
  }
}

function checkPageResources(document: Document, metadata: RouteMetadata | undefined, checkUrl: CheckUrl, report: Report) {
  const scripts = document.querySelectorAll('script')
  if (metadata ? scripts.length !== 1 : scripts.length !== 0) {
    report(metadata ? 'Expected exactly one module entry script' : 'The 404 page must be standalone')
  }

  for (const script of scripts) {
    const source = script.getAttribute('src')
    if (!source || script.getAttribute('type') !== 'module' || script.textContent?.trim()) {
      report('Unexpected inline or non-module script')
    } else {
      checkUrl(source, 'module entry')
    }
  }

  if (document.querySelector('base, iframe, object, embed, meta[http-equiv="refresh" i]')) {
    report('Unexpected embedded content, base override, or HTTP refresh')
  }

  for (const link of document.querySelectorAll('link[href]')) {
    if (metadataKey(link) !== 'canonical') checkUrl(link.getAttribute('href') ?? '', 'link resource')
  }

  for (const node of document.querySelectorAll('*')) {
    for (const { name, value } of node.attributes) {
      if (name.startsWith('on') || name === 'ping') report('Unexpected active HTML attribute: ' + name)
      if (node.localName === 'a' && name === 'href' && /^(?:javascript|vbscript|data):/i.test(value.replace(/\s/g, ''))) {
        report('Unexpected executable navigation URL')
      }
      if (name === 'style') {
        for (const resource of cssResources(value)) checkUrl(resource.value, resource.kind, resource.inline)
      }
      if ((name === 'src' && node.localName !== 'script') || name === 'poster') {
        checkUrl(value, name, true)
      }
      if (name === 'srcset') {
        for (const candidate of value.split(',')) {
          checkUrl(candidate.trim().split(/\s+/)[0] ?? '', 'image source', true)
        }
      }
      if ((name === 'href' || name === 'xlink:href') &&
        (node.localName === 'image' || node.localName === 'use')) {
        checkUrl(value, 'SVG resource', true)
      }
    }
  }

  for (const style of document.querySelectorAll('style')) {
    for (const resource of cssResources(style.textContent ?? '')) {
      checkUrl(resource.value, resource.kind, resource.inline)
    }
  }
}

function checkFallback(document: Document, metadata: RouteMetadata | undefined, knownRoutes: ReadonlySet<string>, base: string, report: Report) {
  const fallback = document.querySelector(metadata ? 'noscript main.static-fallback' : 'main.static-fallback')
  const heading = fallback?.querySelectorAll('h1')
  if (heading?.length !== 1 || !heading[0]?.textContent?.trim()) {
    report('Expected an accessible static fallback heading')
  }
  if (metadata && !Array.from(fallback?.querySelectorAll('p') ?? []).some((p) => p.textContent === metadata.description)) {
    report('Expected the authored route description in the noscript fallback')
  }

  const links = Array.from(fallback?.querySelectorAll('a[href]') ?? [])
    .map((link) => link.getAttribute('href') ?? '')
  if (!links.length || links.some((link) => !knownRoutes.has(link))) {
    report('Static fallback must link to real local routes at the configured base')
  }
  if (!metadata && (!links.includes(base) || !links.includes(base + 'projects/'))) {
    report('Expected Overview and Projects recovery links on the 404 page')
  }
}

export function inspectStaticPage(options: {
  html: string
  metadata: RouteMetadata | undefined
  knownRoutes: ReadonlySet<string>
  base: string
  report: Report
  checkUrl: CheckUrl
}) {
  const { html, metadata, report, checkUrl, knownRoutes, base } = options
  const dom = new JSDOM(html)
  try {
    const { document } = dom.window
    checkHead(document, metadata, report)
    checkPageResources(document, metadata, checkUrl, report)
    checkFallback(document, metadata, knownRoutes, base, report)
  } finally {
    dom.window.close()
  }
}

const sitemapNamespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'

export function inspectSitemap(xml: string, expectedUrls: readonly string[], report: Report) {
  const parser = new SaxesParser({ xmlns: true })
  const hierarchy = ['urlset', 'url', 'loc']
  const urls: string[] = []
  let depth = 0
  let loc = ''
  let locCount = 0
  let badStructure = false

  parser.on('doctype', () => { badStructure = true })
  parser.on('error', () => { badStructure = true })
  parser.on('opentag', ({ local, uri }) => {
    if (hierarchy[depth] !== local || uri !== sitemapNamespace) badStructure = true
    if (depth === 1) locCount = 0
    if (depth === 2) {
      loc = ''
      locCount += 1
    }
    depth += 1
  })
  parser.on('text', (value) => {
    if (depth === 3) loc += value
    else if (value.trim()) badStructure = true
  })
  parser.on('closetag', () => {
    depth -= 1
    if (depth === 2) urls.push(loc)
    if (depth === 1 && locCount !== 1) badStructure = true
  })
  parser.write(xml).close()

  if (badStructure || urls.length !== expectedUrls.length ||
      urls.some((url, index) => url !== expectedUrls[index])) {
    report('Expected one sitemap entry per route with the exact canonical URLs in manifest order')
  }
}
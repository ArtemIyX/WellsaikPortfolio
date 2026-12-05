import type { RouteMetadata } from '../../src/domain/content/catalog-types'
import { routeHeadAttribute, routeHeadEntries } from '../../src/domain/content/route-head'
import { linksPageTitle, workspaces } from '../../src/router/routes'
import type { StaticConfig } from './config'

const headMarkers = ['<!-- portfolio-head:start -->', '<!-- portfolio-head:end -->'] as const
const fallbackMarkers = [
  '<!-- portfolio-fallback:start -->',
  '<!-- portfolio-fallback:end -->',
] as const
const escapeTable: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

const fallbackStyles = `<style>
.static-fallback {
  display: grid;
  gap: var(--space-6);
  max-inline-size: var(--reading-max);
  margin-inline: auto;
  padding: clamp(2rem, 9vi, 6rem) var(--gutter);
}
.static-fallback ul {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-5);
  margin: 0;
  padding: 0;
  list-style: none;
}
.static-fallback a {
  display: inline-flex;
  align-items: center;
  min-block-size: var(--hit-min);
}
</style>`

export function escapeMarkup(value: string) {
  return value.replace(/[&<>"']/g, (character) => escapeTable[character] ?? character)
}

function section(source: string, [open, close]: readonly [string, string]) {
  const opening = source.indexOf(open)
  const start = opening + open.length
  const end = source.indexOf(close, start)
  if (
    opening < 0 ||
    end < 0 ||
    source.indexOf(open, start) !== -1 ||
    source.indexOf(close) !== end ||
    source.indexOf(close, end + close.length) !== -1
  ) {
    throw new Error('Expected one static template section bounded by ' + open + ' and ' + close)
  }
  return { start, end }
}

function replaceSection(source: string, markers: readonly [string, string], body: string) {
  const { start, end } = section(source, markers)
  return source.slice(0, start) + '\n' + body + '\n' + source.slice(end)
}

function attribute(tag: string, name: string) {
  return new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(["\'])([^"\']*)\\1', 'iu').exec(tag)?.[2]
}

function localAsset(url: string | undefined, base: string): string {
  if (!url?.startsWith(base))
    throw new Error(
      'Vite shell asset must start with the configured base: ' + (url ?? 'missing URL'),
    )
  const relative = url.slice(base.length)
  if (
    !relative.startsWith('assets/') ||
    relative.split('/').some((segment) => !/^[A-Za-z0-9_][A-Za-z0-9._-]*$/u.test(segment))
  ) {
    throw new Error('Invalid Vite shell asset URL: ' + url)
  }
  return url
}

export function inspectShell(source: string, base: string) {
  const head = section(source, headMarkers)
  const fallback = section(source, fallbackMarkers)
  const lower = source.toLowerCase()
  const headOpen = lower.search(/<head(?:\s[^>]*)?>/u)
  const bodyOpen = lower.search(/<body(?:\s[^>]*)?>/u)
  if (!(
    headOpen >= 0 &&
    headOpen < head.start &&
    head.end < lower.indexOf('</head>') &&
    bodyOpen >= 0 &&
    bodyOpen < fallback.start &&
    fallback.end < lower.indexOf('</body>')
  )) {
    throw new Error(
      'Static metadata and fallback markers must be inside head and body respectively',
    )
  }

  const managedHead = source.slice(head.start, head.end)
  const rawProfile = managedHead.match(
    /<meta\b[^>]*\bname=["']portfolio-build-profile["'][^>]*>/iu,
  )?.[0]
  const profile = rawProfile === undefined ? undefined : attribute(rawProfile, 'content')
  if (
    (rawProfile !== undefined && profile === undefined) ||
    (profile !== undefined && profile !== 'fixture' && profile !== 'production')
  ) {
    throw new Error('Vite shell build profile is missing or invalid')
  }

  const unowned = replaceSection(replaceSection(source, headMarkers, ''), fallbackMarkers, '')
  if (/<title\b/iu.test(unowned))
    throw new Error('The static metadata title belongs inside its managed section')

  const scripts: string[] = []
  const styles: string[] = []
  const icons: string[] = []
  const assetUrls = new Set<string>()
  for (const [tag] of unowned.matchAll(/<(?:script|link|meta)\b[^>]*>/giu)) {
    if (/^<script\b/iu.test(tag)) {
      const url = localAsset(attribute(tag, 'src'), base)
      scripts.push(url)
      assetUrls.add(url)
    } else if (/^<link\b/iu.test(tag)) {
      const rel = attribute(tag, 'rel')?.toLowerCase()
      if (rel === 'canonical')
        throw new Error('Canonical link belongs inside the managed metadata section')
      const url = localAsset(attribute(tag, 'href'), base)
      if (rel === 'stylesheet') styles.push(url)
      if (rel === 'icon') icons.push(url)
      assetUrls.add(url)
    } else {
      const name = attribute(tag, 'name')?.toLowerCase()
      const property = attribute(tag, 'property')?.toLowerCase()
      if (
        name === 'description' ||
        name === 'robots' ||
        name?.startsWith('twitter:') ||
        property?.startsWith('og:')
      ) {
        throw new Error('Route metadata belongs inside the managed metadata section')
      }
    }
  }

  if (!scripts.length || !styles.length)
    throw new Error('Expected built Vite script and stylesheet URLs')
  return { profile, assetUrls: [...assetUrls], styles, icons }
}

function renderHead(title: string, route: RouteMetadata | undefined) {
  const tags = routeHeadEntries(route).map(
    ({ element, attributes }) =>
      `<${element} ${routeHeadAttribute} ${Object.entries(attributes)
        .map(([name, value]) => `${name}="${escapeMarkup(value)}"`)
        .join(' ')}>`,
  )
  return [`<title>${escapeMarkup(title)}</title>`, ...tags, fallbackStyles].join('\n')
}

function pageHeading(route: RouteMetadata, catalog: StaticConfig['catalog']): string {
  if (route.path === '/') return catalog.profile.name
  const workspace = workspaces.find(({ path }) => path === route.path)
  if (workspace) return workspace.id === 'links' ? linksPageTitle : workspace.label
  const project = catalog.projects.find(({ id }) => route.path === '/projects/' + id + '/')
  if (project) return project.title
  const studio = catalog.studios.find(({ id }) => route.path === '/career/studios/' + id + '/')
  if (studio) return studio.name
  throw new Error('Static route has no catalog heading: ' + route.path)
}

function fallback(heading: string, description: string, base: string, recoveryOnly = false) {
  const links = workspaces.filter(
    ({ id }) => !recoveryOnly || id === 'overview' || id === 'projects',
  )
  const navigation = links
    .map(
      ({ path, label }) => `<li><a href="${escapeMarkup(base + path.slice(1))}">${label}</a></li>`,
    )
    .join('')
  return [
    '<main class="static-fallback">',
    `<h1>${escapeMarkup(heading)}</h1>`,
    `<p>${escapeMarkup(description)}</p>`,
    `<nav aria-label="Portfolio workspaces"><ul>${navigation}</ul></nav>`,
    '</main>',
  ].join('\n')
}

export function renderRoute(
  source: string,
  route: RouteMetadata,
  catalog: StaticConfig['catalog'],
) {
  const headed = replaceSection(source, headMarkers, renderHead(route.title, route))
  return replaceSection(
    headed,
    fallbackMarkers,
    '<noscript>\n' +
      fallback(pageHeading(route, catalog), route.description, catalog.site.basePath) +
      '\n</noscript>',
  )
}

export function renderNotFound(
  site: StaticConfig['catalog']['site'],
  { styles, icons }: Pick<ReturnType<typeof inspectShell>, 'styles' | 'icons'>,
) {
  const resources = [
    ...icons.map((url) => `<link rel="icon" href="${escapeMarkup(url)}">`),
    ...styles.map((url) => `<link rel="stylesheet" href="${escapeMarkup(url)}">`),
  ].join('\n')
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    '<meta name="color-scheme" content="dark">',
    renderHead('Page not found | ' + site.siteName, undefined),
    resources,
    '</head>',
    '<body>',
    fallback(
      'Page not found',
      'This address does not match a page in the portfolio.',
      site.basePath,
      true,
    ),
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

export function renderSitemap(routes: readonly RouteMetadata[]) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...routes.map(({ canonical }) => `  <url><loc>${escapeMarkup(canonical)}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n')
}

import path from 'node:path'
import type { Registry } from '../../src/domain/content/schema'
import { projectRoleIds } from '../../src/domain/content/relationships'
import { codePointOrder, displayPath, errorMessage, inspectPath, readProjectText } from './files'
import { compileMarkdown, searchBodyLimit, type MarkdownDocument } from './markdown'
import { ContentErrors } from './registry'

type Project = Registry['projects'][number]
type AssetRecord = Registry['assets'][number]
type SearchDocument = {
  id: string
  title: string
  summary: string
  categories: string
  technologies: string
  tags: string
  body: string
  categoryIds: readonly string[]
  technologyIds: readonly string[]
}
type RouteMetadata = {
  path: string
  title: string
  description: string
  canonical: string
  imageUrl?: string
  imageAlt?: string
}
type Documents = {
  markdown: Record<string, MarkdownDocument>
  snippets: Record<string, string>
}

const entryRoutePaths = [
  ['/', 'Overview'], ['/career/', 'Career'], ['/projects/', 'Projects'],
  ['/links/', 'Links'], ['/contacts/', 'Contacts'],
] as const

function routeManifest(registry: Registry, assets: ReadonlyMap<string, AssetRecord>): RouteMetadata[] {
  const { site } = registry
  function page(
    routePath: string,
    title: string,
    description?: string,
    seo?: { title?: string; description?: string; image?: string; imageAlt?: string },
  ): RouteMetadata {
    const imageId = seo?.image ?? site.defaultShareImage
    const asset = imageId ? assets.get(imageId) : undefined
    const imageUrl = asset ? new URL(site.basePath + asset.path, site.publicOrigin).href : undefined
    const imageAlt = seo?.image ? seo.imageAlt : site.defaultShareImageAlt
    return {
      path: routePath,
      title: seo?.title ?? (routePath === '/' ? title : `${title} | ${site.siteName}`),
      description: seo?.description ?? description ?? site.defaultDescription,
      canonical: new URL(site.basePath + routePath.slice(1), site.publicOrigin).href,
      ...(imageUrl ? { imageUrl, ...(imageAlt ? { imageAlt } : {}) } : {}),
    }
  }

  const workspaces = entryRoutePaths.map(([routePath, title]) => {
    if (routePath === '/') return page(routePath, site.siteName, registry.profile.biography, registry.profile.seo)
    if (routePath === '/contacts/') return page(routePath, title, registry.contacts.intro, registry.contacts.seo)
    if (routePath === '/links/') return page(routePath, title, registry.links.intro, registry.links.seo)
    return page(routePath, title)
  })
  return [
    ...workspaces,
    ...registry.projects.map((project) => page(`/projects/${project.id}/`, project.title, project.summary, project.seo)),
    ...registry.studios.map((studio) => page(`/career/studios/${studio.id}/`, studio.name, studio.description, studio.seo)),
  ].sort((a, b) => codePointOrder(a.path, b.path))
}

function projectSummary(project: Project, registry: Registry) {
  const {
    id, title, summary, kind, disclosure, categoryIds, technologyIds, tags = [], status, period,
    featuredOrder, cover, related = [],
  } = project
  const roleIds = projectRoleIds(project, registry.roles)
  return { id, title, summary, kind, disclosure, categoryIds, technologyIds, tags, status, period, featuredOrder, cover, roleIds, related }
}

function searchDocument(project: Project, documents: Documents, registry: Registry): SearchDocument {
  const categories = registry.categories.filter((category) => project.categoryIds.includes(category.id))
    .map((category) => category.label).join(' ')
  const technologies = registry.technologies.filter((technology) => project.technologyIds.includes(technology.id))
    .flatMap((technology) => [technology.label, ...(technology.aliases ?? [])]).join(' ')
  const { id, title, summary, categoryIds, technologyIds } = project
  const body = [
    project.searchText,
    project.presentation.kind === 'custom' ? project.presentation.searchText : undefined,
    ...Object.values(documents.markdown).map((document) => document.searchText),
  ].filter(Boolean).join(' ').slice(0, searchBodyLimit)
  return { id, title, summary, categoryIds, technologyIds, categories, technologies, tags: project.tags?.join(' ') ?? '', body }
}

function contentReferences(project: Project) {
  const markdown = new Set<string>()
  const snippets = new Set<string>()
  const custom = new Set<string>()
  const { presentation } = project
  const transcript = (reference: Project['video']) => {
    if (reference?.transcript) markdown.add(reference.transcript)
  }

  transcript(project.video)
  switch (presentation.kind) {
    case 'markdown':
      presentation.documents.forEach((document) => markdown.add(document.path))
      break
    case 'mixed':
      for (const block of presentation.blocks) {
        if (block.type === 'markdown') markdown.add(block.path)
        if (block.type === 'video') transcript(block.video)
        if (block.type === 'code') snippets.add(block.path)
        if (block.type === 'custom') custom.add(block.key)
      }
      break
    case 'custom':
      custom.add(presentation.key)
      break
  }
  return { markdown, snippets, custom }
}

const presentationKey = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function loaderSource(name: string, imports: ReadonlyMap<string, string>, returnsDefault: boolean) {
  const lines = [...imports].sort(([a], [b]) => codePointOrder(a, b)).map(([key, file]) => {
    const promise = `import(${JSON.stringify(file)})`
    return `  ${JSON.stringify(key)}: () => ${returnsDefault ? promise + '.then((module) => module.default)' : promise},`
  })
  return `// Generated from validated content.\nexport const ${name} = {\n${lines.join('\n')}${lines.length ? '\n' : ''}} as const\n`
}

function jsonText(value: unknown) {
  return JSON.stringify(value, null, 2) + '\n'
}

export async function prepareOutputs(
  checkout: string,
  paths: { source: string; output: string },
  registry: Registry,
) {
  const { assets: entries, projects, ...eager } = registry
  const assets = new Map(entries.map((asset) => [asset.id, asset]))
  const routes = routeManifest(registry, assets)
  const routePaths = new Set(routes.map((route) => route.path))
  const staged = new Map<string, string>()
  const detailImports = new Map<string, string>()
  const markdownImports = new Map<string, string>()
  const presentationImports = new Map<string, string>()
  const search: SearchDocument[] = []
  const errors: string[] = []

  for (const project of projects) {
    const directory = path.join(paths.source, 'projects', project.id)
    const references = contentReferences(project)
    const documents: Documents = { markdown: {}, snippets: {} }
    for (const source of references.markdown) {
      try {
        const input = await readProjectText(checkout, directory, source)
        documents.markdown[source] = compileMarkdown(input, {
          source, projectId: project.id, basePath: registry.site.basePath, routePaths, assets,
        })
      } catch (error) {
        errors.push(`${displayPath(checkout, directory)}/${source}: ${errorMessage(error)}`)
      }
    }
    for (const source of references.snippets) {
      try {
        if (!source.startsWith('snippets/')) throw new Error('Snippets must be placed under snippets/')
        documents.snippets[source] = await readProjectText(checkout, directory, source)
      } catch (error) {
        errors.push(`${displayPath(checkout, directory)}/${source}: ${errorMessage(error)}`)
      }
    }
    for (const key of references.custom) {
      try {
        const [owner, name, ...extra] = key.split('/')
        if (owner !== project.id || !name || !presentationKey.test(name) || extra.length) {
          throw new Error('Presentation keys must belong to their project')
        }
        const file = name === 'presentation'
          ? path.join(directory, 'Presentation.vue') : path.join(directory, 'components', name + '.vue')
        await inspectPath(checkout, file, 'file')
        const importPath = displayPath(paths.output, file)
        presentationImports.set(key, importPath.startsWith('.') ? importPath : './' + importPath)
      } catch (error) {
        errors.push(`${displayPath(checkout, directory)}/project.json:presentation:${key}: ${errorMessage(error)}`)
      }
    }

    const detail = `project-details/${project.id}.json`
    detailImports.set(project.id, './' + detail)
    staged.set(detail, jsonText(project))
    if (references.markdown.size || references.snippets.size) {
      const target = `project-documents/${project.id}.json`
      markdownImports.set(project.id, './' + target)
      staged.set(target, jsonText(documents))
    }
    search.push(searchDocument(project, documents, registry))
  }
  if (errors.length) throw new ContentErrors(errors)

  staged.set('catalog.json', jsonText({
    ...eager,
    links: { ...eager.links, groups: eager.links.groups.filter((group) => group.links.length) },
    projects: projects.map((project) => projectSummary(project, registry)),
  }))
  staged.set('asset-manifest.json', jsonText(entries))
  staged.set('route-manifest.json', jsonText(routes))
  staged.set('search-documents.json', jsonText(search))
  staged.set('project-loaders.ts', loaderSource('projectLoaders', detailImports, true))
  staged.set('markdown-loaders.ts', loaderSource('markdownLoaders', markdownImports, true))
  staged.set('presentation-loaders.ts', loaderSource('presentationLoaders', presentationImports, false))
  return staged
}

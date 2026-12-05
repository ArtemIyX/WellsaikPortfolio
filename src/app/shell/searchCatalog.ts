import { catalog } from '@/domain/content/catalog'

function normalize(value: string) {
  return value.normalize('NFKC').toLowerCase()
}

export function findCatalogProjects(search: string) {
  const tokens = normalize(search).trim().split(/\s+/).filter(Boolean)

  if (!tokens.length) return catalog.projects

  return catalog.projects.filter((project) => {
    const categories = catalog.categories
      .filter(({ id }) => project.categoryIds.includes(id))
      .map(({ label }) => label)
    const technologies = catalog.technologies
      .filter(({ id }) => project.technologyIds.includes(id))
      .flatMap(({ label, aliases }) => [label, ...(aliases ?? [])])
    const text = normalize([project.title, project.summary, ...project.tags, ...categories, ...technologies].join(' '))
    return tokens.every((token) => text.includes(token))
  })
}

import type { ProjectSummary } from '@/domain/content/catalog-types'
import type { Category, ProjectKind, ProjectStatus, Technology } from '@/domain/content/schema'
import type { ProjectQuery, ProjectQueryOptions } from '@/router/project-query'
import { projectStatusLabels } from './project-facts'
import { compareProjectIds, compareProjectTitles, sortProjects } from './projectSort'

export const projectKindLabels = {
  'commercial-game': 'Commercial game',
  'independent-game': 'Independent game',
  'engine-technology': 'Engine technology',
  application: 'Application',
  library: 'Library',
  research: 'Research',
  'developer-tool': 'Developer tool',
} as const satisfies Record<ProjectKind, string>

interface FilterCatalog {
  categories: readonly Category[]
  technologies: readonly Technology[]
  projects: readonly ProjectSummary[]
}

export interface ProjectFilterOptions {
  categories: readonly Category[]
  technologies: readonly Technology[]
  kinds: readonly ProjectKind[]
  statuses: readonly ProjectStatus[]
}

export type ProjectFilterDimension = 'categoryIds' | 'technologyIds' | 'kinds' | 'statuses'

export interface ProjectResults {
  matching: readonly ProjectSummary[]
  featured: readonly ProjectSummary[]
  other: readonly ProjectSummary[]
  count: number
  hasActiveFilters: boolean
  hasFeatured: boolean
}

// DEV-9 can supply ranked document matches tied to the query that produced them.
export interface ProjectSearchRanking {
  query: string
  projectIds: readonly string[]
}

function normalize(text: string) {
  return text.normalize('NFKC').trim().toLowerCase()
}

export function tokenizeProjectSearch(text: string): string[] {
  return normalize(text).match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:\+\+|#)?/gu) ?? []
}

function matchesTokens(tokens: readonly string[], query: readonly string[]) {
  return query.every((term) =>
    term.endsWith('++') || term.endsWith('#')
      ? tokens.includes(term)
      : tokens.some((token) => token.startsWith(term)),
  )
}

function intersects(first: readonly string[], second: ReadonlySet<string>) {
  return second.size === 0 || first.some((value) => second.has(value))
}

function compareLabel(first: { label: string; id: string }, second: { label: string; id: string }) {
  return compareProjectTitles(
    { title: first.label, id: first.id },
    { title: second.label, id: second.id },
  )
}

function enumByLabel<T extends string>(
  values: ReadonlySet<T>,
  labels: Readonly<Record<T, string>>,
) {
  return [...values].sort((a, b) =>
    compareLabel({ label: labels[a], id: a }, { label: labels[b], id: b }),
  )
}

function buildFilterOptions(content: FilterCatalog): ProjectFilterOptions {
  const kinds = new Set(content.projects.map(({ kind }) => kind))
  const statuses = new Set(content.projects.flatMap(({ status }) => (status ? [status] : [])))
  return {
    categories: [...content.categories].sort(
      (a, b) => a.order - b.order || compareProjectIds(a.id, b.id),
    ),
    technologies: [...content.technologies].sort(compareLabel),
    kinds: enumByLabel(kinds, projectKindLabels),
    statuses: enumByLabel(statuses, projectStatusLabels),
  }
}

function tokensByProject(content: FilterCatalog) {
  const categories = new Map(content.categories.map(({ id, label }) => [id, label]))
  const technologies = new Map(
    content.technologies.map(({ id, label, aliases }) => [id, [label, ...(aliases ?? [])]]),
  )

  return new Map(
    content.projects.map((project) => {
      const fields = [
        project.title,
        project.summary,
        ...project.tags,
        projectKindLabels[project.kind],
        ...(project.status ? [projectStatusLabels[project.status]] : []),
        ...project.categoryIds.flatMap((id) => [id, categories.get(id) ?? '']),
        ...project.technologyIds.flatMap((id) => [id, ...(technologies.get(id) ?? [])]),
      ]
      return [project.id, [...new Set(fields.flatMap(tokenizeProjectSearch))]]
    }),
  )
}

function queryRanks(query: string, ranking: ProjectSearchRanking | undefined) {
  if (!query || !ranking || normalize(ranking.query) !== query) return undefined
  const ranks = new Map<string, number>()
  ranking.projectIds.forEach((id, rank) => {
    if (!ranks.has(id)) ranks.set(id, rank)
  })
  return ranks
}

export function createProjectFilterEngine(content: FilterCatalog) {
  const options = buildFilterOptions(content)
  const queryOptions: ProjectQueryOptions = {
    categoryIds: new Set(options.categories.map(({ id }) => id)),
    technologyIds: new Set(options.technologies.map(({ id }) => id)),
    kinds: new Set(options.kinds),
    statuses: new Set(options.statuses),
  }
  const tokens = tokensByProject(content)
  const hasFeatured = content.projects.some(({ featuredOrder }) => featuredOrder !== undefined)

  function match(
    filters: ProjectQuery,
    currentMonth: number,
    ranking?: ProjectSearchRanking,
  ): ProjectResults {
    const query = normalize(filters.query)
    const terms = tokenizeProjectSearch(query)
    const ranks = queryRanks(query, ranking)
    const categories = new Set(filters.categoryIds)
    const technologies = new Set(filters.technologyIds)
    const kinds = new Set(filters.kinds)
    const statuses = new Set(filters.statuses)

    const candidates = content.projects.filter((project) => {
      if (
        !intersects(project.categoryIds, categories) ||
        !intersects(project.technologyIds, technologies)
      )
        return false
      if (kinds.size > 0 && !kinds.has(project.kind)) return false
      if (statuses.size > 0 && (!project.status || !statuses.has(project.status))) return false
      if (!query) return true
      if (ranks) return ranks.has(project.id)
      return terms.length > 0 && matchesTokens(tokens.get(project.id) ?? [], terms)
    })

    const matching = sortProjects(candidates, filters.sort, currentMonth, ranks)
    return {
      matching,
      featured: matching.filter(({ featuredOrder }) => featuredOrder !== undefined),
      other: matching.filter(({ featuredOrder }) => featuredOrder === undefined),
      count: matching.length,
      hasActiveFilters: Boolean(
        query || categories.size || technologies.size || kinds.size || statuses.size,
      ),
      hasFeatured,
    }
  }

  return { options, queryOptions, match }
}

import type { ProjectQuery } from '@/router/project-query'
import { projectStatusLabels } from './project-facts'
import { projectKindLabels, type ProjectFilterOptions } from './projectFilters'

function choices<T extends string>(
  ids: readonly T[],
  labels: Readonly<Record<T, string>>,
) {
  return ids.map((id) => ({ id, label: labels[id] }))
}

export function projectFacetGroups(options: ProjectFilterOptions) {
  const groups = [
    { key: 'categoryIds', legend: 'Categories', choices: options.categories },
    { key: 'technologyIds', legend: 'Technologies', choices: options.technologies },
    { key: 'kinds', legend: 'Project types', choices: choices(options.kinds, projectKindLabels) },
    { key: 'statuses', legend: 'Statuses', choices: choices(options.statuses, projectStatusLabels) },
  ] as const

  return groups.filter(({ choices }) => choices.length)
}

export function selectedProjectFacets(filters: ProjectQuery, groups: ReturnType<typeof projectFacetGroups>) {
  return groups.flatMap(({ key, choices }) => {
    const chosen = new Set<string>(filters[key])
    return choices.flatMap(({ id, label }) => chosen.has(id) ? [{ key, id, label }] : [])
  })
}

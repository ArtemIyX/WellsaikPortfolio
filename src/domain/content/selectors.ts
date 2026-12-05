import { catalog } from './catalog'
import type { ProjectSummary } from './catalog-types'

const projectsById = new Map(catalog.projects.map((project) => [project.id, project]))
const categoriesById = new Map(catalog.categories.map((category) => [category.id, category]))
const technologiesById = new Map(
  catalog.technologies.map((technology) => [technology.id, technology]),
)
const rolesById = new Map(catalog.roles.map((role) => [role.id, role]))
const studiosById = new Map(catalog.studios.map((studio) => [studio.id, studio]))

function resolveIds<T>(ids: readonly string[], lookup: ReadonlyMap<string, T>): T[] {
  return ids.flatMap((id) => {
    const value = lookup.get(id)
    return value === undefined ? [] : [value]
  })
}

export function getProjectSummary(id: string | undefined): ProjectSummary | undefined {
  return id === undefined ? undefined : projectsById.get(id)
}

export function getProjectContext(project: Readonly<ProjectSummary>) {
  return {
    categories: resolveIds(project.categoryIds, categoriesById),
    technologies: resolveIds(project.technologyIds, technologiesById),
    roles: resolveIds(project.roleIds, rolesById),
  }
}

export function getStudioForRole(id: string) {
  const role = rolesById.get(id)
  return role ? studiosById.get(role.studioId) : undefined
}

export function getRelatedProjects(project: Readonly<ProjectSummary>) {
  return project.related.flatMap((relation) => {
    const target = projectsById.get(relation.targetProjectId)
    return target ? [{ relation, target }] : []
  })
}

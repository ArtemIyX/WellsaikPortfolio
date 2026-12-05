import type { PortfolioCatalog } from '@/domain/content/catalog-types'

export function resolveOverviewContent(content: PortfolioCatalog) {
  const { profile, projects, roles } = content
  const projectsById = new Map(projects.map((project) => [project.id, project]))
  const rolesById = new Map(roles.map((role) => [role.id, role]))

  const selectedProjects = profile.featuredProjectIds.flatMap((id) => {
    const project = projectsById.get(id)
    return project ? [project] : []
  })
  const highlights = (profile.highlights ?? []).map((highlight) => ({
    ...highlight,
    studioId: highlight.roleId ? rolesById.get(highlight.roleId)?.studioId : undefined,
  }))

  return { selectedProjects, highlights }
}

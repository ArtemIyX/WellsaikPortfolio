import type { PortfolioCatalog } from '@/domain/content/catalog-types'
import { careerMilestones, currentEmployment } from '@/features/career/careerModel'

export function resolveOverviewContent(content: PortfolioCatalog) {
  const { profile, projects } = content
  const projectsById = new Map(projects.map((project) => [project.id, project]))

  const selectedProjects = profile.featuredProjectIds.flatMap((id) => {
    const project = projectsById.get(id)
    return project ? [project] : []
  })
  return { selectedProjects, employment: currentEmployment(content), milestones: careerMilestones(content) }
}

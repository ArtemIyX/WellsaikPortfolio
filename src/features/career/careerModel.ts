import type { ProjectSummary } from '@/domain/content/catalog-types'
import type { EmploymentRole, Period, Studio, Technology } from '@/domain/content/schema'
import { formatAuthoredDate } from '@/features/projects/project-facts'
import {
  arrangeTimeline,
  compareId,
  monthBounds,
  periodGeometry,
  type TimelineEntry,
  type TimelineModel,
} from './timelineMath'

interface CareerCatalog {
  studios: readonly Studio[]
  roles: readonly EmploymentRole[]
  projects: readonly ProjectSummary[]
  technologies: readonly Technology[]
}

export interface CareerRole {
  role: EmploymentRole
  periodLabel: string | undefined
  projects: readonly ProjectSummary[]
  technologies: readonly Technology[]
}

export interface CareerStudio {
  studio: Studio
  roles: readonly CareerRole[]
}

export interface CareerModel {
  studios: readonly CareerStudio[]
  timeline: TimelineModel | undefined
}

export function formatCareerPeriod(period: Period | undefined): string | undefined {
  if (!period) return undefined
  const start = period.start && formatAuthoredDate(period.start)
  if (period.end.kind === 'ongoing') return start ? start + ' to Present' : 'Present'
  const end = period.end.date && formatAuthoredDate(period.end.date)
  if (start && end) return start === end ? start : start + ' to ' + end
  if (start) return 'Started ' + start
  if (end) return 'Ended ' + end
  return undefined
}

function startMonth(role: EmploymentRole | undefined) {
  const start = role?.period?.start
  return start ? monthBounds(start).start : undefined
}

function compareStart(a: number | undefined, b: number | undefined, direction: 1 | -1) {
  if (a === undefined) return b === undefined ? 0 : 1
  if (b === undefined) return -1
  return (a - b) * direction
}

function compareRoles(a: CareerRole, b: CareerRole, direction: 1 | -1) {
  return (
    compareStart(startMonth(a.role), startMonth(b.role), direction) ||
    compareId(a.role.id, b.role.id)
  )
}

export function chronologicalRoles(roles: readonly CareerRole[]): CareerRole[] {
  return [...roles].sort((a, b) => compareRoles(a, b, 1))
}

function projectsForRoles(content: CareerCatalog) {
  const byId = new Map(content.projects.map((project) => [project.id, project]))
  const byRole = new Map<string, Set<ProjectSummary>>()

  function associate(roleId: string, project: ProjectSummary) {
    const group = byRole.get(roleId)
    if (group) group.add(project)
    else byRole.set(roleId, new Set([project]))
  }

  for (const project of content.projects) {
    for (const roleId of project.roleIds) associate(roleId, project)
  }
  for (const role of content.roles) {
    for (const projectId of role.projectIds ?? []) {
      const project = byId.get(projectId)
      if (project) associate(role.id, project)
    }
  }
  return byRole
}

export function buildCareerStudios(content: CareerCatalog): CareerStudio[] {
  const projectsByRole = projectsForRoles(content)
  const technologiesById = new Map(
    content.technologies.map((technology) => [technology.id, technology]),
  )
  const group = new Map<string, CareerRole[]>()

  for (const role of content.roles) {
    const technologies = (role.technologyIds ?? []).flatMap((id) => {
      const technology = technologiesById.get(id)
      return technology ? [technology] : []
    })
    const row: CareerRole = {
      role,
      periodLabel: formatCareerPeriod(role.period),
      projects: [...(projectsByRole.get(role.id) ?? [])].sort((a, b) => compareId(a.id, b.id)),
      technologies,
    }
    const roles = group.get(role.studioId)
    if (roles) roles.push(row)
    else group.set(role.studioId, [row])
  }

  return content.studios
    .map((studio) => ({
      studio,
      roles: (group.get(studio.id) ?? []).sort((a, b) => compareRoles(a, b, -1)),
    }))
    .sort(
      (a, b) =>
        compareStart(startMonth(a.roles[0]?.role), startMonth(b.roles[0]?.role), -1) ||
        compareId(a.studio.id, b.studio.id),
    )
}

function timelineEntries(studios: readonly CareerStudio[], currentMonth: number) {
  const entries: TimelineEntry[] = []
  const commercialProjects = new Map<
    string,
    {
      project: ProjectSummary
      role: CareerRole
      studioName: string
    }
  >()

  for (const { studio, roles } of studios) {
    for (const row of roles) {
      const { role, periodLabel, projects } = row
      const geometry = periodGeometry(role.period, currentMonth)
      if (geometry && periodLabel) {
        entries.push({
          ...geometry,
          id: 'role:' + role.id,
          kind: 'role',
          roleId: role.id,
          title: role.title,
          studioName: studio.name,
          periodLabel,
        })
      }

      for (const project of projects) {
        // Commercial classification comes from authored project metadata.
        if (project.kind !== 'commercial-game') continue
        const current = commercialProjects.get(project.id)
        if (!current || compareRoles(row, current.role, 1) < 0) {
          commercialProjects.set(project.id, { project, role: row, studioName: studio.name })
        }
      }
    }
  }

  for (const { project, role, studioName } of commercialProjects.values()) {
    // The relationship locates the text equivalent. Only the project's own period positions it.
    const geometry = periodGeometry(project.period, currentMonth)
    const periodLabel = formatCareerPeriod(project.period)
    if (geometry && periodLabel) {
      entries.push({
        ...geometry,
        id: 'project:' + project.id,
        kind: 'project',
        roleId: role.role.id,
        title: project.title,
        studioName,
        periodLabel,
      })
    }
  }
  return entries
}

export function buildCareerModel(content: CareerCatalog, currentMonth: number): CareerModel {
  const studios = buildCareerStudios(content)
  return { studios, timeline: arrangeTimeline(timelineEntries(studios, currentMonth)) }
}

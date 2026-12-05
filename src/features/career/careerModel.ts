import type { ProjectSummary } from '@/domain/content/catalog-types'
import type { EmploymentRole, Period, Studio, Technology } from '@/domain/content/schema'
import { formatAuthoredDate } from '@/features/projects/project-facts'
import { firstAuthoredMonth } from '@/domain/content/date-months'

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

export interface CareerEntry {
  studio: Studio
  entry: CareerRole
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
  return start ? firstAuthoredMonth(start) : undefined
}

function compareStart(a: number | undefined, b: number | undefined, direction: 1 | -1) {
  if (a === undefined) return b === undefined ? 0 : 1
  if (b === undefined) return -1
  return a === b ? 0 : (a < b ? -1 : 1) * direction
}

function compareId(a: string, b: string) {
  return a === b ? 0 : a < b ? -1 : 1
}

function currentMonth() {
  const now = new Date()
  return now.getUTCFullYear() * 12 + now.getUTCMonth()
}

export function currentEmployment({ roles, studios }: Pick<CareerCatalog, 'roles' | 'studios'>) {
  const studiosById = new Map(studios.map((studio) => [studio.id, studio]))
  const month = currentMonth()
  const ongoing = roles
    .filter((role) => {
      const start = startMonth(role)
      return role.period?.end.kind === 'ongoing' && (start === undefined || start <= month)
    })
    .sort((a, b) => compareStart(startMonth(a), startMonth(b), -1) || compareId(a.id, b.id))

  for (const role of ongoing) {
    const studio = studiosById.get(role.studioId)
    if (studio) return { role, studio }
  }
}

export function careerMilestones({ roles, studios }: Pick<CareerCatalog, 'roles' | 'studios'>) {
  const studiosById = new Map(studios.map((studio) => [studio.id, studio]))
  const month = currentMonth()
  return roles.flatMap(({ id, period, studioId }) => {
    const studio = studiosById.get(studioId)
    if (!studio || !period) return []
    const end = period.end.kind === 'ended' ? period.end.date : undefined
    const date = period.start ?? end
    if (!date) return []
    const order = firstAuthoredMonth(date)
    if (order > month) return []

    const startYear = period.start?.value.slice(0, 4)
    const endYear = end?.value.slice(0, 4)
    const years = period.end.kind === 'ongoing'
      ? `${startYear}–Present`
      : startYear && endYear
        ? startYear === endYear ? startYear : `${startYear}–${endYear}`
        : startYear ? `Started ${startYear}` : `Ended ${endYear}`

    return [{ id, studio: studio.name, years, order, ongoing: period.end.kind === 'ongoing' }]
  }).sort((a, b) => a.order - b.order || compareId(a.id, b.id))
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

function timelineMonth(entry: CareerRole) {
  const period = entry.role.period
  if (period?.start) return firstAuthoredMonth(period.start)
  if (period?.end.kind === 'ended' && period.end.date) return firstAuthoredMonth(period.end.date)
  if (period?.end.kind === 'ongoing') return Number.POSITIVE_INFINITY
  return undefined
}

export function buildCareerEntries(content: CareerCatalog) {
  const studios = buildCareerStudios(content)
  const entries: CareerEntry[] = studios
    .flatMap(({ studio, roles }) => roles.map((entry) => ({ studio, entry })))
    .sort((a, b) =>
      compareStart(timelineMonth(a.entry), timelineMonth(b.entry), -1) ||
      compareId(a.entry.role.id, b.entry.role.id),
    )

  return {
    datedRoles: entries.filter(({ entry }) => entry.periodLabel !== undefined),
    undatedRoles: entries.filter(({ entry }) => entry.periodLabel === undefined),
    studiosWithoutRoles: studios.filter(({ roles }) => !roles.length).map(({ studio }) => studio),
  }
}

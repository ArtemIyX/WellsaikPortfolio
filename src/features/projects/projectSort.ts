import type { ProjectSummary } from '@/domain/content/catalog-types'
import type { ProjectSort } from '@/router/project-query'

const byEnglish = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

export function compareProjectIds(first: string, second: string) {
  return first === second ? 0 : first < second ? -1 : 1
}

export function compareProjectTitles(
  first: Pick<ProjectSummary, 'title' | 'id'>,
  second: Pick<ProjectSummary, 'title' | 'id'>,
) {
  return byEnglish.compare(first.title, second.title) || compareProjectIds(first.id, second.id)
}

function compareKnown(first: number | undefined, second: number | undefined, direction: 1 | -1) {
  if (first === undefined) return second === undefined ? 0 : 1
  if (second === undefined) return -1
  return (first - second) * direction
}

function recentDate(project: ProjectSummary, currentMonth: number) {
  const period = project.period
  if (!period) return undefined

  if (period.end.kind === 'ongoing' && Number.isSafeInteger(currentMonth)) {
    const year = Math.floor(currentMonth / 12)
    return year * 13 + (currentMonth - year * 12) + 1
  }

  const date = (period.end.kind === 'ended' ? period.end.date : undefined) ?? period.start
  if (!date) return undefined
  // Put exact months before year-only dates within that year. The year stays year-only in the UI.
  const month = date.precision === 'month' ? Number(date.value.slice(5, 7)) : 0
  return Number(date.value.slice(0, 4)) * 13 + month
}

export function sortProjects(
  projects: readonly ProjectSummary[],
  sort: ProjectSort,
  currentMonth: number,
  rank?: ReadonlyMap<string, number>,
) {
  const ordered = [...projects]
  if (sort === 'title-asc') return ordered.sort(compareProjectTitles)
  if (sort === 'recent') {
    const dates = new Map(ordered.map((project) => [project.id, recentDate(project, currentMonth)]))
    return ordered.sort(
      (first, second) =>
        compareKnown(dates.get(first.id), dates.get(second.id), -1) ||
        compareProjectTitles(first, second),
    )
  }
  return ordered.sort(
    (first, second) =>
      (rank
        ? compareKnown(rank.get(first.id), rank.get(second.id), 1)
        : compareKnown(first.featuredOrder, second.featuredOrder, 1)) ||
      compareProjectTitles(first, second),
  )
}

import type { ProjectSummary } from '@/domain/content/catalog-types'

const byEnglish = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

function compareProjectIds(first: string, second: string) {
  return first === second ? 0 : first < second ? -1 : 1
}

function compareProjectTitles(
  first: Pick<ProjectSummary, 'title' | 'id'>,
  second: Pick<ProjectSummary, 'title' | 'id'>,
) {
  return byEnglish.compare(first.title, second.title) || compareProjectIds(first.id, second.id)
}

function compareFeaturedOrder(first: number | undefined, second: number | undefined) {
  if (first === undefined) return second === undefined ? 0 : 1
  if (second === undefined) return -1
  return first - second
}

export function orderProjects(projects: readonly ProjectSummary[]) {
  return [...projects].sort(
    (first, second) =>
      compareFeaturedOrder(first.featuredOrder, second.featuredOrder) ||
      compareProjectTitles(first, second),
  )
}

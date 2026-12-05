import type { DateMark, Period, ProjectKind, ProjectStatus } from '@/domain/content/schema'

export const projectKindLabels = {
  'commercial-game': 'Commercial game',
  'independent-game': 'Independent game',
  'engine-technology': 'Engine technology',
  application: 'Application',
  library: 'Library',
  research: 'Research',
  'developer-tool': 'Developer tool',
} as const satisfies Record<ProjectKind, string>

const monthLabel = new Intl.DateTimeFormat('en', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

export const projectStatusLabels = {
  released: 'Released',
  'in-development': 'In development',
  prototype: 'Prototype',
  archived: 'Archived',
  maintained: 'Maintained',
} as const satisfies Record<ProjectStatus, string>

export function formatAuthoredDate(date: DateMark) {
  if (date.precision === 'year') return date.value
  return monthLabel.format(new Date(date.value + '-01T00:00:00Z'))
}

export function formatProjectPeriod(period: Period | undefined) {
  if (!period) return undefined

  const start = period.start && formatAuthoredDate(period.start)
  if (period.end.kind === 'ongoing') return start ? start + ' to present' : 'Ongoing'
  const end = period.end.date && formatAuthoredDate(period.end.date)

  if (start && end) return start === end ? start : start + ' to ' + end
  if (start) return 'Started ' + start
  if (end) return 'Ended ' + end
  return undefined
}

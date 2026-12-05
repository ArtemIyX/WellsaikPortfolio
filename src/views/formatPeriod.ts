import type { Period } from '@/domain/content/schema'

type DateMark = NonNullable<Period['start']>
const monthYear = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' })

function formatDate(mark: DateMark) {
  return mark.precision === 'year' ? mark.value : monthYear.format(new Date(mark.value + '-01T00:00:00Z'))
}

export function formatPeriod(period: Period | undefined) {
  if (!period) return ''
  const start = period.start ? formatDate(period.start) : ''
  const end = period.end.kind === 'ongoing' ? 'Present' : period.end.date ? formatDate(period.end.date) : ''
  return start && end ? `${start} to ${end}` : start || end
}

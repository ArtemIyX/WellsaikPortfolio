import type { DateMark, Period } from '@/domain/content/schema'

const monthsInYear = 12
const monthLabels = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]
const tickLimit = 240

export const timelineMinZoom = 1
export const timelineMaxZoom = 8

// The end is exclusive throughout timeline geometry.
export interface MonthRange {
  start: number
  end: number
}

export interface PeriodGeometry extends MonthRange {
  startUncertain?: MonthRange
  endUncertain?: MonthRange
}

export interface TimelineEntry extends PeriodGeometry {
  id: string
  kind: 'role' | 'project'
  roleId: string
  title: string
  studioName: string
  periodLabel: string
}

export interface TimelineItem extends TimelineEntry {
  lane: number
}

export interface TimelineModel extends MonthRange {
  laneCount: number
  items: readonly TimelineItem[]
}

type TickGranularity = 'year' | 'quarter' | 'month'

export interface TimelineTick {
  month: number
  label: string
  granularity: TickGranularity
}

export function monthIndexFromDate(date: Date) {
  return date.getUTCFullYear() * monthsInYear + date.getUTCMonth()
}

export function monthBounds(mark: DateMark): MonthRange {
  const yearStart = Number(mark.value.slice(0, 4)) * monthsInYear
  if (mark.precision === 'year') return { start: yearStart, end: yearStart + monthsInYear }
  const month = yearStart + Number(mark.value.slice(5, 7)) - 1
  return { start: month, end: month + 1 }
}

export function periodGeometry(
  period: Period | undefined,
  currentMonth: number,
): PeriodGeometry | undefined {
  if (!period?.start) return undefined

  const since = monthBounds(period.start)
  const until =
    period.end.kind === 'ongoing'
      ? { start: currentMonth, end: currentMonth + 1 }
      : period.end.date && monthBounds(period.end.date)

  if (!until || !Number.isSafeInteger(until.end) || until.end <= since.start) return undefined

  return {
    start: since.start,
    end: until.end,
    ...(period.start.precision === 'year'
      ? {
          startUncertain: { start: since.start, end: Math.min(since.end, until.end) },
        }
      : {}),
    ...(period.end.kind === 'ended' && period.end.date?.precision === 'year'
      ? {
          endUncertain: { start: Math.max(since.start, until.start), end: until.end },
        }
      : {}),
  }
}

export function compareId(first: string, second: string) {
  return first === second ? 0 : first < second ? -1 : 1
}

export function arrangeTimeline(entries: readonly TimelineEntry[]): TimelineModel | undefined {
  const ordered = [...entries].sort((a, b) => a.start - b.start || compareId(a.id, b.id))
  const first = ordered[0]
  if (!first) return undefined

  const laneEnds: number[] = []
  let end = first.end
  const items = ordered.map((entry) => {
    const free = laneEnds.findIndex((laneEnd) => laneEnd <= entry.start)
    const lane = free === -1 ? laneEnds.length : free
    laneEnds[lane] = entry.end
    end = Math.max(end, entry.end)
    return { ...entry, lane }
  })
  return { start: first.start, end, laneCount: laneEnds.length, items }
}

function tickInterval(monthsBetween: number): { step: number; granularity: TickGranularity } {
  if (monthsBetween <= 1) return { step: 1, granularity: 'month' }
  if (monthsBetween <= 3) return { step: 3, granularity: 'quarter' }
  if (monthsBetween <= 6) return { step: 6, granularity: 'quarter' }

  const years = Math.max(1, monthsBetween / monthsInYear)
  const magnitude = 10 ** Math.floor(Math.log10(years))
  const multiple = [1, 2, 5, 10].find((candidate) => candidate * magnitude >= years) ?? 10
  return { step: multiple * magnitude * monthsInYear, granularity: 'year' }
}

function tickLabel(month: number, granularity: TickGranularity) {
  const year = Math.floor(month / monthsInYear)
  const withinYear = month - year * monthsInYear
  if (granularity === 'year') return String(year)
  if (granularity === 'quarter') return 'Q' + (Math.floor(withinYear / 3) + 1) + ' ' + year
  return monthLabels[withinYear] + ' ' + year
}

export function getTimelineTicks(
  range: MonthRange,
  visibleMonths = range.end - range.start,
  maxVisibleTicks = 8,
): TimelineTick[] {
  const span = range.end - range.start
  if (!Number.isSafeInteger(range.start) || !Number.isSafeInteger(range.end) || span <= 0) return []

  const visible = Number.isFinite(visibleMonths) ? Math.min(span, Math.max(1, visibleMonths)) : span
  const density = Number.isFinite(maxVisibleTicks)
    ? Math.min(24, Math.max(2, Math.floor(maxVisibleTicks)))
    : 8
  const { step, granularity } = tickInterval(Math.max(visible / density, span / tickLimit))
  const ticks: TimelineTick[] = []
  for (let month = Math.ceil(range.start / step) * step; month < range.end; month += step) {
    ticks.push({ month, label: tickLabel(month, granularity), granularity })
  }
  return ticks
}

export function clampTimelineZoom(value: number) {
  if (!Number.isFinite(value)) return timelineMinZoom
  return Math.min(timelineMaxZoom, Math.max(timelineMinZoom, value))
}

export function monthFraction(month: number, range: MonthRange) {
  const span = range.end - range.start
  if (!(span > 0) || !Number.isFinite(month)) return 0
  return Math.min(1, Math.max(0, (month - range.start) / span))
}

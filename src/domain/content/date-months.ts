import type { DateMark } from './schema'

const monthsInYear = 12

export function firstAuthoredMonth(date: DateMark) {
  const yearStart = Number(date.value.slice(0, 4)) * monthsInYear
  return date.precision === 'year' ? yearStart : yearStart + Number(date.value.slice(5, 7)) - 1
}

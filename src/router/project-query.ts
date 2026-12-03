import type { LocationQuery, LocationQueryRaw } from 'vue-router'
import type { ProjectKind, ProjectStatus } from '@/domain/content/schema'

const views = ['showcase', 'explorer', 'graph'] as const
const sortOrders = ['featured', 'title-asc', 'recent'] as const
const kinds = [
  'commercial-game',
  'independent-game',
  'engine-technology',
  'application',
  'library',
  'research',
  'developer-tool',
] as const satisfies readonly ProjectKind[]
const statuses = [
  'released',
  'in-development',
  'prototype',
  'archived',
  'maintained',
] as const satisfies readonly ProjectStatus[]

export const projectQueryMaxCodePoints = 120
const maxFilters = 32

export type ProjectMode = (typeof views)[number]
export type ProjectSort = (typeof sortOrders)[number]

export interface ProjectQuery {
  view: ProjectMode
  categoryIds: readonly string[]
  technologyIds: readonly string[]
  kinds: readonly ProjectKind[]
  statuses: readonly ProjectStatus[]
  sort: ProjectSort
  query: string
}

export interface ProjectQueryOptions {
  categoryIds: ReadonlySet<string>
  technologyIds: ReadonlySet<string>
  kinds?: ReadonlySet<ProjectKind>
  statuses?: ReadonlySet<ProjectStatus>
}

function singleton(value: LocationQuery[string] | undefined) {
  return typeof value === 'string' ? value : undefined
}

function choice<T extends string>(value: string | undefined, options: readonly T[], fallback: T) {
  return options.find((option) => option === value) ?? fallback
}

export function limitProjectQueryInput(value: string) {
  let codePoints = 0
  let codeUnits = 0
  for (const character of value) {
    if (codePoints === projectQueryMaxCodePoints) break
    codePoints += 1
    codeUnits += character.length
  }
  return value.slice(0, codeUnits)
}

function normalizeQuery(value: string) {
  return limitProjectQueryInput(value.trim()).trimEnd()
}

function selectedIds(value: LocationQuery[string] | undefined, known: ReadonlySet<string>) {
  const values = Array.isArray(value) ? value : [value]
  return normalizedIds(
    values.flatMap((id) => (typeof id === 'string' && known.has(id) ? [id] : [])),
  )
}

function selectedEnums<T extends string>(
  value: LocationQuery[string] | undefined,
  choices: readonly T[],
  enabled: ReadonlySet<T> | undefined,
) {
  const selected = new Set(Array.isArray(value) ? value : [value])
  return choices.filter((item) => selected.has(item) && (!enabled || enabled.has(item))).sort()
}

function normalizedIds(values: readonly string[]) {
  return [...new Set(values)].sort().slice(0, maxFilters)
}

export function parseProjectQuery(
  query: LocationQuery,
  options: ProjectQueryOptions,
): ProjectQuery {
  return {
    view: choice(singleton(query.view), views, 'showcase'),
    categoryIds: selectedIds(query.category, options.categoryIds),
    technologyIds: selectedIds(query.tech, options.technologyIds),
    kinds: selectedEnums(query.kind, kinds, options.kinds),
    statuses: selectedEnums(query.status, statuses, options.statuses),
    sort: choice(singleton(query.sort), sortOrders, 'featured'),
    query: normalizeQuery(singleton(query.q) ?? ''),
  }
}

export function serializeProjectQuery(filters: ProjectQuery): LocationQueryRaw {
  const query: LocationQueryRaw = {}
  if (filters.view !== 'showcase') query.view = filters.view
  if (filters.categoryIds.length) query.category = normalizedIds(filters.categoryIds)
  if (filters.technologyIds.length) query.tech = normalizedIds(filters.technologyIds)
  if (filters.kinds.length) query.kind = normalizedIds(filters.kinds)
  if (filters.statuses.length) query.status = normalizedIds(filters.statuses)
  if (filters.sort !== 'featured') query.sort = filters.sort
  const text = normalizeQuery(filters.query)
  if (text) query.q = text
  return query
}

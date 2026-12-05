import type { LocationQuery, LocationQueryRaw } from 'vue-router'

export type ProjectLayout = 'grid' | 'list'

export function parseProjectLayout(query: LocationQuery): ProjectLayout {
  if (query.layout === 'grid' || query.layout === 'list') return query.layout
  return query.view === 'explorer' ? 'list' : 'grid'
}

export function serializeProjectLayout(layout: ProjectLayout): LocationQueryRaw {
  return layout === 'list' ? { layout } : {}
}

import type { LocationQuery, LocationQueryRaw } from 'vue-router'

export type ProjectMode = 'showcase' | 'explorer'
export type ExplorerLayout = 'list' | 'grid'

export function parseProjectMode(query: LocationQuery): ProjectMode {
  return query.view === 'explorer' ? 'explorer' : 'showcase'
}

export function parseExplorerLayout(query: LocationQuery): ExplorerLayout {
  return query.layout === 'grid' ? 'grid' : 'list'
}

export function serializeProjectMode(
  mode: ProjectMode,
  layout: ExplorerLayout = 'list',
): LocationQueryRaw {
  if (mode === 'showcase') return {}
  return layout === 'grid' ? { view: mode, layout } : { view: mode }
}

export const snapshotLimit = 30

export interface NavigationViewState {
  selectedProjectId?: string
  overviewProjects?: number | 'list'
}

export interface ScrollSnapshot {
  entryKey: string
  routePath: string
  scrollTop: number
  focusKey?: string
  view: NavigationViewState
}

export interface NavigationSession {
  snapshots: ScrollSnapshot[]
}

const maxValue = 10_000_000

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finite(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function id(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
}

export function validEntryKey(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9-]{1,96}$/.test(value)
}

export function validFocusKey(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_:-]{1,120}$/.test(value)
}

export function validSnapshotPath(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 125 && /^\/(?:[a-z0-9-]+\/){0,3}$/.test(value)
}

export function normalizeView(value: unknown): NavigationViewState {
  if (!isRecord(value)) return {}
  const view: NavigationViewState = {}
  if (id(value.selectedProjectId)) view.selectedProjectId = value.selectedProjectId
  if (value.overviewProjects === 'list' || finite(value.overviewProjects, 0, 1)) {
    view.overviewProjects = value.overviewProjects
  }
  return view
}

function parseSnapshot(value: unknown): ScrollSnapshot | undefined {
  if (!isRecord(value) || !validEntryKey(value.entryKey) || !validSnapshotPath(value.routePath))
    return
  if (!finite(value.scrollTop, 0, maxValue)) return
  return {
    entryKey: value.entryKey,
    routePath: value.routePath,
    scrollTop: value.scrollTop,
    ...(validFocusKey(value.focusKey) ? { focusKey: value.focusKey } : {}),
    view: normalizeView(value.view),
  }
}

export function readNavigationSession(stored: string | null): NavigationSession {
  try {
    if (!stored || stored.length > 65_536) return { snapshots: [] }
    const value: unknown = JSON.parse(stored)
    if (!isRecord(value) || value.schemaVersion !== 1 || !Array.isArray(value.snapshots)) {
      return { snapshots: [] }
    }
    const snapshots = new Map<string, ScrollSnapshot>()
    for (const raw of value.snapshots) {
      const snapshot = parseSnapshot(raw)
      if (snapshot) snapshots.set(snapshot.entryKey, snapshot)
    }

    return { snapshots: [...snapshots.values()].slice(-snapshotLimit) }
  } catch {
    return { snapshots: [] }
  }
}

export function rememberSnapshot(snapshots: readonly ScrollSnapshot[], snapshot: ScrollSnapshot) {
  return [...snapshots.filter((entry) => entry.entryKey !== snapshot.entryKey), snapshot].slice(
    -snapshotLimit,
  )
}

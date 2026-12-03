import { documentKey, type DocumentRef } from '@/router/routes'

export const tabLimit = 8
export const snapshotLimit = 30

export interface SessionTab {
  document: DocumentRef
  lastVisitedAt: number
}

export interface NavigationViewState {
  selectedProjectId?: string
  projectFiltersOpen?: boolean
  graphViewport?: { x: number; y: number; zoom: number }
  graphSelectedNodeId?: string
  selectedRoleId?: string
  timeline?: { zoom: number; scrollLeft: number }
}

export interface ScrollSnapshot {
  entryKey: string
  routePath: string
  scrollTop: number
  focusKey?: string
  view: NavigationViewState
}

export interface NavigationSession {
  tabs: SessionTab[]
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

function graphNodeId(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const separator = value.indexOf(':')
  const kind = value.slice(0, separator)
  return separator > 0 &&
    (kind === 'project' || kind === 'category' || kind === 'technology') &&
    id(value.slice(separator + 1))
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
  if (typeof value.projectFiltersOpen === 'boolean') view.projectFiltersOpen = value.projectFiltersOpen
  if (id(value.selectedRoleId)) view.selectedRoleId = value.selectedRoleId
  if (graphNodeId(value.graphSelectedNodeId)) view.graphSelectedNodeId = value.graphSelectedNodeId
  const camera = value.graphViewport
  if (
    isRecord(camera) &&
    finite(camera.x, -maxValue, maxValue) &&
    finite(camera.y, -maxValue, maxValue) &&
    finite(camera.zoom, 0.001, 2.5)
  ) {
    view.graphViewport = { x: camera.x, y: camera.y, zoom: camera.zoom }
  }
  const timeline = value.timeline
  if (
    isRecord(timeline) &&
    finite(timeline.zoom, 0.01, 100) &&
    finite(timeline.scrollLeft, 0, maxValue)
  ) {
    view.timeline = { zoom: timeline.zoom, scrollLeft: timeline.scrollLeft }
  }
  return view
}

function parseTab(value: unknown): SessionTab | undefined {
  if (!isRecord(value) || !isRecord(value.document)) return
  const { kind, id: docId } = value.document
  if ((kind !== 'project' && kind !== 'studio') || !id(docId)) return
  if (!finite(value.lastVisitedAt, 0, Number.MAX_SAFE_INTEGER)) return
  return { document: { kind, id: docId }, lastVisitedAt: value.lastVisitedAt }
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

export function readNavigationSession(
  stored: string | null,
  hasDocument: (document: DocumentRef) => boolean,
): NavigationSession {
  try {
    if (!stored || stored.length > 65_536) return { tabs: [], snapshots: [] }
    const value: unknown = JSON.parse(stored)
    if (
      !isRecord(value) ||
      value.schemaVersion !== 1 ||
      !Array.isArray(value.tabs) ||
      !Array.isArray(value.snapshots)
    ) {
      return { tabs: [], snapshots: [] }
    }
    const tabs = new Map<string, SessionTab>()
    for (const raw of value.tabs) {
      const tab = parseTab(raw)
      if (tab && hasDocument(tab.document)) tabs.set(documentKey(tab.document), tab)
    }
    const recent = [...tabs.values()]
      .sort((a, b) => b.lastVisitedAt - a.lastVisitedAt)
      .slice(0, tabLimit)
    const snapshots = new Map<string, ScrollSnapshot>()
    for (const raw of value.snapshots) {
      const snapshot = parseSnapshot(raw)
      if (snapshot) snapshots.set(snapshot.entryKey, snapshot)
    }

    return {
      tabs: [...tabs.values()].filter((tab) => recent.includes(tab)),
      snapshots: [...snapshots.values()].slice(-snapshotLimit),
    }
  } catch {
    return { tabs: [], snapshots: [] }
  }
}

export function visitTab(
  tabs: readonly SessionTab[],
  document: DocumentRef,
  now: number,
): SessionTab[] {
  const key = documentKey(document)
  const prior = tabs.findIndex((tab) => documentKey(tab.document) === key)
  const lastVisitedAt = Math.max(now, ...tabs.map((tab) => tab.lastVisitedAt + 1))
  const tab = { document, lastVisitedAt }
  if (prior >= 0) return tabs.map((entry, index) => (index === prior ? tab : entry))

  const next = [...tabs]
  if (next.length >= tabLimit) {
    const oldest = next.reduce(
      (position, entry, index) =>
        entry.lastVisitedAt < (next[position]?.lastVisitedAt ?? Infinity) ? index : position,
      0,
    )
    next.splice(oldest, 1)
  }
  return [...next, tab]
}

export function rememberSnapshot(snapshots: readonly ScrollSnapshot[], snapshot: ScrollSnapshot) {
  return [...snapshots.filter((entry) => entry.entryKey !== snapshot.entryKey), snapshot].slice(
    -snapshotLimit,
  )
}

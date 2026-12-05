import { computed, nextTick, onScopeDispose, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import {
  isNavigationFailure,
  NavigationFailureType,
  START_LOCATION,
  useRouter,
  type RouteLocationNormalized,
  type RouteLocationRaw,
} from 'vue-router'
import { catalog } from '@/domain/content/catalog'
import {
  documentFromRoute,
  documentWorkspace,
  routeForDocument,
  routeForWorkspace,
  workspaces,
  type DocumentRef,
  type Workspace,
} from '@/router/routes'
import {
  isRecord,
  normalizeView,
  readNavigationSession,
  rememberSnapshot,
  validEntryKey,
  validFocusKey,
  validSnapshotPath,
  type NavigationViewState,
  type ScrollSnapshot,
} from './session'

export interface DocumentReturnLink {
  to: RouteLocationRaw
  workspace: 'overview' | ReturnType<typeof documentWorkspace>
  onClick: (event: MouseEvent) => Promise<void>
}

interface ReturnOrigin {
  entryKey: string
  workspace: Workspace
  url: string
}

interface DocumentRestore {
  entryKey: string
  path: string
  snapshot?: ScrollSnapshot
  hash: string
}

const documentIds = {
  project: new Set(catalog.projects.map(({ id }) => id)),
  studio: new Set(catalog.studios.map(({ id }) => id)),
}

function usesCaseStudyLayout(document: DocumentRef | null) {
  return document?.kind === 'project' &&
    (document.id === 'new-journey-mmorpg' ||
      document.id === 'swiss-tech-capital-mobile-app' ||
      document.id === 'coffeee-io-multiplayer-shooter' ||
      document.id === 'riftborn' ||
      document.id === 'rockbelt' ||
      catalog.projects.some(({ id, detailLayout }) => id === document.id && detailLayout === 'technical'))
}

function plainClick(event: MouseEvent) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey
  )
}

function entryId() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
  )
}

export const useNavigation = defineStore('portfolio-navigation', () => {
  const router = useRouter()
  const history = router.options.history
  const storageKey = 'portfolio-engine:navigation:v1:' + history.base
  let snapshots: ScrollSnapshot[] = []
  const activeDocument = computed(() => documentFromRoute(router.currentRoute.value))
  const caseStudyLayout = computed(() => usesCaseStudyLayout(activeDocument.value))
  const mastheadBack = computed(() => {
    const current = activeDocument.value
    return current && caseStudyLayout.value ? returnLink(current) : undefined
  })
  const navigationPending = ref(false)
  const failedTarget = shallowRef<RouteLocationRaw>()
  const navigationError = computed(() => failedTarget.value !== undefined)
  const reopenHref = computed(() => {
    if (!failedTarget.value) return
    const { href } = router.resolve(failedTarget.value)
    const target = new URL(href, window.location.href)
    if (target.origin === window.location.origin) return href
  })
  const viewState = shallowRef<NavigationViewState>({})
  const origin = shallowRef<ReturnOrigin>()
  let scroller: HTMLElement | null = null
  let activeEntry = ''
  const pendingPath = ref<string>()
  const actionRequest = shallowRef<{ path: string; cancel: () => void }>()
  const actionNavigationPending = computed(() =>
    navigationPending.value && actionRequest.value?.path === pendingPath.value,
  )

  function trackActionNavigation(target: RouteLocationRaw, cancel: () => void) {
    const request = { path: router.resolve(target).fullPath, cancel }
    actionRequest.value?.cancel()
    actionRequest.value = request
    return () => {
      if (actionRequest.value === request) actionRequest.value = undefined
    }
  }
  let persistTimer: ReturnType<typeof setTimeout> | undefined
  let restoreFrame: number | undefined
  let documentRestoreFrame: number | undefined
  let pendingDocumentRestore: DocumentRestore | undefined
  let restoreVersion = 0
  let stopNavigation: (() => void) | undefined

  function setScroller(element: HTMLElement | null) {
    scroller = element
  }

  function scrollTarget() {
    if (scroller && /^(auto|scroll|overlay)$/.test(window.getComputedStyle(scroller).overflowY))
      return scroller
    return document.scrollingElement ?? document.documentElement
  }

  function flush() {
    if (persistTimer !== undefined) clearTimeout(persistTimer)
    persistTimer = undefined
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({
          schemaVersion: 1,
          snapshots,
        }),
      )
    } catch {
      // Navigation still works with per-page memory when storage is denied.
    }
  }

  function requestFlush() {
    if (persistTimer !== undefined) clearTimeout(persistTimer)
    persistTimer = setTimeout(flush, 150)
  }

  function capture(routePath: string) {
    if (
      !activeEntry ||
      !validSnapshotPath(routePath) ||
      pendingDocumentRestore?.entryKey === activeEntry
    )
      return
    const focused = document.activeElement?.closest<HTMLElement>('[data-focus-key]')
    const focusKey = focused && scroller?.contains(focused) ? focused.dataset.focusKey : undefined
    snapshots = rememberSnapshot(snapshots, {
      entryKey: activeEntry,
      routePath,
      scrollTop: Math.max(0, scrollTarget().scrollTop),
      ...(validFocusKey(focusKey) ? { focusKey } : {}),
      view: viewState.value,
    })
    requestFlush()
  }

  function focusContent(key?: string) {
    if (!scroller) return
    const target = key
      ? Array.from(scroller.querySelectorAll<HTMLElement>('[data-focus-key]')).find(
          (element) => element.dataset.focusKey === key,
        )
      : undefined
    const heading = scroller.querySelector<HTMLElement>('h1')
    if (heading && !heading.hasAttribute('tabindex')) heading.tabIndex = -1
    const focusTarget = target ?? heading
    focusTarget?.focus({ preventScroll: true })
  }

  function cancelDocumentRestore() {
    if (documentRestoreFrame !== undefined) window.cancelAnimationFrame(documentRestoreFrame)
    documentRestoreFrame = undefined
    pendingDocumentRestore = undefined
  }

  function projectRendered(path: string) {
    const pending = pendingDocumentRestore
    if (
      !pending ||
      pending.path !== path ||
      pending.entryKey !== activeEntry ||
      documentRestoreFrame !== undefined
    )
      return
    void nextTick(() => {
      if (pending !== pendingDocumentRestore || documentRestoreFrame !== undefined) return
      documentRestoreFrame = window.requestAnimationFrame(() => {
        if (pending !== pendingDocumentRestore || pending.entryKey !== activeEntry) return
        cancelDocumentRestore()
        const { snapshot, hash } = pending
        if (snapshot) {
          const active = document.activeElement
          if (
            snapshot.focusKey &&
            (active === document.body || active === scroller?.querySelector('h1'))
          ) {
            focusContent(snapshot.focusKey)
          }
          scrollTarget().scrollTop = snapshot.scrollTop
        } else if (hash) {
          document.getElementById(hash.slice(1))?.scrollIntoView()
        }
      })
    })
  }

  function restore(
    snapshot: ScrollSnapshot | undefined,
    focus: boolean,
    reset: boolean,
    hash: string,
  ) {
    const sequence = ++restoreVersion
    if (restoreFrame !== undefined) window.cancelAnimationFrame(restoreFrame)
    void nextTick(() => {
      if (sequence !== restoreVersion) return
      restoreFrame = window.requestAnimationFrame(() => {
        if (sequence !== restoreVersion) return
        restoreFrame = undefined
        if (focus) focusContent(snapshot?.focusKey)
        if (snapshot) scrollTarget().scrollTop = snapshot.scrollTop
        else if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
        else if (reset) scrollTarget().scrollTop = 0
      })
    })
  }

  function readOrigin(value: unknown): ReturnOrigin | undefined {
    if (!isRecord(value) || !validEntryKey(value.entryKey) || typeof value.url !== 'string') return
    if (
      value.url.length > 4096 ||
      !value.url.startsWith('/') ||
      value.url.startsWith('//') ||
      value.url.includes('\\')
    )
      return
    const resolved = router.resolve(value.url)
    const workspace = workspaces.find(
      ({ id, path }) => id === resolved.name && path === resolved.path,
    )?.id
    if (!workspace) return
    return { entryKey: value.entryKey, workspace, url: resolved.fullPath }
  }

  function workspaceOrigin(
    route: RouteLocationNormalized,
    entryKey: string,
  ): ReturnOrigin | undefined {
    return readOrigin({ entryKey, url: route.fullPath })
  }

  function restoreKey(snapshotKey: unknown, path: string) {
    if (!validEntryKey(snapshotKey)) return
    return snapshots.find(
      (snapshot) => snapshot.entryKey === snapshotKey && snapshot.routePath === path,
    )
  }

  function setViewState(value: NavigationViewState) {
    viewState.value = normalizeView(value)
  }

  function settle(to: RouteLocationNormalized, from: RouteLocationNormalized) {
    const oldEntry = activeEntry
    const priorOrigin = origin.value
    const state = history.state
    const knownEntry = validEntryKey(state.portfolioEntry) ? state.portfolioEntry : undefined
    activeEntry = knownEntry ?? entryId()
    const sameEntry = oldEntry === activeEntry
    const document = documentFromRoute(to)
    const persistedOrigin = readOrigin(state.portfolioOrigin)
    const destination =
      document && documentIds[document.kind].has(document.id) ? document : undefined
    const nextOrigin = destination
      ? (persistedOrigin ??
        (knownEntry
          ? undefined
          : (workspaceOrigin(from, oldEntry) ?? priorOrigin)))
      : undefined
    origin.value = nextOrigin

    if (!knownEntry || state.portfolioRestore !== undefined) {
      history.replace(to.fullPath, {
        ...state,
        portfolioEntry: activeEntry,
        portfolioOrigin: nextOrigin
          ? {
              entryKey: nextOrigin.entryKey,
              url: nextOrigin.url,
            }
          : null,
        portfolioRestore: undefined,
      })
    }

    const snapshot = !sameEntry
      ? (restoreKey(activeEntry, to.path) ?? restoreKey(state.portfolioRestore, to.path))
      : undefined
    const initial = from === START_LOCATION
    const newPage = to.path !== from.path || initial
    if (snapshot || newPage) viewState.value = snapshot?.view ?? {}
    const focus = (!initial || Boolean(destination)) && (newPage || Boolean(snapshot))
    const hash = to.hash !== from.hash || newPage ? to.hash : ''
    cancelDocumentRestore()
    if (destination?.kind === 'project' && (snapshot || hash)) {
      pendingDocumentRestore = { entryKey: activeEntry, path: to.path, snapshot, hash }
      restore(undefined, focus, newPage, '')
    } else {
      restore(snapshot, focus, newPage, hash)
    }
  }

  function clearNavigationError() {
    failedTarget.value = undefined
  }

  function start() {
    if (stopNavigation) return stopNavigation
    try {
      snapshots = readNavigationSession(sessionStorage.getItem(storageKey)).snapshots
    } catch {
      // Browser storage is optional.
    }

    const unregisterStart = router.beforeEach((to, from) => {
      if (!navigationPending.value && !navigationError.value) capture(from.path)
      pendingPath.value = to.fullPath
      if (actionRequest.value?.path !== to.fullPath) actionRequest.value?.cancel()
      clearNavigationError()
      navigationPending.value = from === START_LOCATION || to.path !== from.path
    })
    const unregisterFinish = router.afterEach((to, from, failure) => {
      if (!failure || pendingPath.value === to.fullPath) {
        navigationPending.value = false
        pendingPath.value = undefined
      }
      if (!failure) {
        settle(to, from)
      } else if (
        navigationError.value &&
        from !== START_LOCATION &&
        isNavigationFailure(failure, NavigationFailureType.duplicated)
      ) {
        clearNavigationError()
        restore(undefined, true, false, '')
      }
    })
    const unregisterError = router.onError((_error, to) => {
      if (pendingPath.value !== to.fullPath) return
      navigationPending.value = false
      pendingPath.value = undefined
      failedTarget.value = to.fullPath
    })

    const pageHide = () => {
      if (!navigationPending.value && !navigationError.value)
        capture(router.currentRoute.value.path)
      flush()
    }
    window.addEventListener('pagehide', pageHide)
    if (router.currentRoute.value !== START_LOCATION)
      settle(router.currentRoute.value, START_LOCATION)

    stopNavigation = () => {
      pageHide()
      unregisterStart()
      unregisterFinish()
      unregisterError()
      window.removeEventListener('pagehide', pageHide)
      restoreVersion += 1
      cancelDocumentRestore()
      if (restoreFrame !== undefined) window.cancelAnimationFrame(restoreFrame)
      restoreFrame = undefined
      stopNavigation = undefined
    }
    return stopNavigation
  }

  async function push(target: RouteLocationRaw) {
    try {
      return !(await router.push(target))
    } catch {
      // Router errors leave the shell available with a retry action.
      return false
    }
  }

  async function retryNavigation() {
    const target = failedTarget.value
    if (target) await push(target)
  }

  function reopenNavigation(event: MouseEvent) {
    const href = reopenHref.value
    if (!href || !plainClick(event)) return
    const target = new URL(href, window.location.href)
    if (target.pathname !== window.location.pathname || target.search !== window.location.search) return

    // A native link to the current address with a fragment may only scroll.
    // Reload on explicit activation so even that address gets a new module graph.
    event.preventDefault()
    if (target.hash !== window.location.hash) {
      window.history.replaceState(window.history.state, '', target.href)
    }
    window.location.reload()
  }

  async function openDocument(document: DocumentRef) {
    if (documentIds[document.kind].has(document.id)) await push(routeForDocument(document))
  }

  function startWithSnapshot(saved: ReturnOrigin): RouteLocationRaw {
    const { path, query, hash } = router.resolve(saved.url)
    return { path, query, hash, state: { portfolioRestore: saved.entryKey } }
  }

  function returnLink(document: DocumentRef): DocumentReturnLink {
    const from = origin.value
    let workspace: DocumentReturnLink['workspace'] = documentWorkspace(document)
    if (document.kind === 'project' && from?.workspace === 'career') workspace = 'career'
    if (document.kind === 'project' && from?.workspace === 'overview') workspace = 'overview'
    const saved = from?.workspace === workspace ? from : undefined
    const to = saved ? startWithSnapshot(saved) : routeForWorkspace(workspace)
    return {
      to,
      workspace,
      async onClick(event) {
        if (!plainClick(event)) return
        event.preventDefault()
        if (workspace === 'overview' && saved && history.state.back === saved.url) {
          router.back()
          return
        }
        await push(to)
      },
    }
  }

  onScopeDispose(() => stopNavigation?.())

  return {
    activeDocument,
    caseStudyLayout,
    mastheadBack,
    navigationPending,
    actionNavigationPending,
    trackActionNavigation,
    navigationError,
    viewState,
    setViewState,
    setScroller,
    projectRendered,
    openDocument,
    returnLink,
    retryNavigation,
    reopenHref,
    reopenNavigation,
    clearNavigationError,
    start,
  }
})

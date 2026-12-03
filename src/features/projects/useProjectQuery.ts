import { computed, onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { catalog } from '@/domain/content/catalog'
import { monthIndexFromDate } from '@/features/career/timelineMath'
import {
  limitProjectQueryInput,
  parseProjectQuery,
  serializeProjectQuery,
  type ProjectMode,
  type ProjectQuery,
  type ProjectSort,
} from '@/router/project-query'
import { routeForWorkspace } from '@/router/routes'
import {
  createProjectFilterEngine,
  type ProjectFilterDimension,
  type ProjectSearchRanking,
} from './projectFilters'

export const projectQueryDebounceMs = 120

const engine = createProjectFilterEngine(catalog)

function toggle<T extends string>(selected: readonly T[], item: T): T[] {
  return selected.includes(item) ? selected.filter((value) => value !== item) : [...selected, item]
}

interface QueryOptions {
  ranking?: MaybeRefOrGetter<ProjectSearchRanking | undefined>
  currentMonth?: () => number
}

export function useProjectQuery({ ranking, currentMonth }: QueryOptions = {}) {
  const route = useRoute()
  const router = useRouter()
  const filters = computed(() => parseProjectQuery(route.query, engine.queryOptions))
  const draft = ref(filters.value.query)
  const results = computed(() =>
    engine.match(
      filters.value,
      currentMonth?.() ?? monthIndexFromDate(new Date()),
      toValue(ranking),
    ),
  )

  let timer: ReturnType<typeof setTimeout> | undefined
  let textRevision = 0
  let navigationRevision = 0
  let disposed = false
  let writing: { path: string } | undefined
  let pushing: { path: string; inputRevision: number } | undefined
  let queuedAction = Promise.resolve()

  function cancelText() {
    textRevision += 1
    clearTimeout(timer)
    timer = undefined
  }

  function location(next: ProjectQuery) {
    return { ...routeForWorkspace('projects', serializeProjectQuery(next)), hash: route.hash }
  }

  async function replaceText(revision: number) {
    if (disposed || revision !== textRevision || route.name !== 'projects') return
    const target = location({ ...filters.value, query: draft.value })
    const path = router.resolve(target).fullPath
    if (path === route.fullPath && !writing) return

    const attempt = { path }
    writing = attempt
    try {
      await router.replace(target)
    } catch {
      // The shell displays router load errors and owns its retry action.
    } finally {
      if (writing === attempt) writing = undefined
    }
  }

  function setText(value: string) {
    draft.value = limitProjectQueryInput(value)
    cancelText()
    const revision = textRevision
    timer = setTimeout(() => {
      timer = undefined
      void replaceText(revision)
    }, projectQueryDebounceMs)
  }

  function pushChange(change: (current: ProjectQuery) => ProjectQuery) {
    cancelText()
    const query = draft.value
    const revision = navigationRevision
    const inputRevision = textRevision

    // Resolve each explicit control against the URL committed by the previous one.
    queuedAction = queuedAction.then(async () => {
      if (disposed || revision !== navigationRevision || route.name !== 'projects') return
      const target = location({ ...change(filters.value), query })
      const attempt = { path: router.resolve(target).fullPath, inputRevision }
      pushing = attempt
      try {
        await router.push(target)
      } catch {
        // The shell displays router load errors and owns its retry action.
      } finally {
        if (pushing === attempt) pushing = undefined
      }
    })
    return queuedAction
  }

  function changeFilter(dimension: ProjectFilterDimension, id: string) {
    if (dimension === 'categoryIds' && engine.queryOptions.categoryIds.has(id)) {
      return pushChange((current) => ({ ...current, categoryIds: toggle(current.categoryIds, id) }))
    }
    if (dimension === 'technologyIds' && engine.queryOptions.technologyIds.has(id)) {
      return pushChange((current) => ({
        ...current,
        technologyIds: toggle(current.technologyIds, id),
      }))
    }
    if (dimension === 'kinds') {
      const kind = engine.options.kinds.find((value) => value === id)
      if (kind) return pushChange((current) => ({ ...current, kinds: toggle(current.kinds, kind) }))
    }
    if (dimension === 'statuses') {
      const status = engine.options.statuses.find((value) => value === id)
      if (status)
        return pushChange((current) => ({ ...current, statuses: toggle(current.statuses, status) }))
    }
    return Promise.resolve()
  }

  function setSort(sort: ProjectSort) {
    return pushChange((current) => ({ ...current, sort }))
  }

  function setView(view: ProjectMode) {
    return pushChange((current) => ({ ...current, view }))
  }

  function modeLocation(view: ProjectMode) {
    return location({ ...filters.value, view, query: draft.value })
  }

  function clear() {
    draft.value = ''
    return pushChange((current) => ({
      ...current,
      categoryIds: [],
      technologyIds: [],
      kinds: [],
      statuses: [],
    }))
  }

  const removeGuard = router.beforeEach((to, from) => {
    if (from.name !== 'projects' || to.fullPath === writing?.path || to.fullPath === pushing?.path)
      return
    cancelText()
    writing = undefined
    pushing = undefined
    if (to.name !== 'projects') navigationRevision += 1
  })

  const removeHistoryListener = router.options.history.listen(() => {
    cancelText()
    writing = undefined
    pushing = undefined
    navigationRevision += 1
  })

  watch(
    () => route.fullPath,
    (path) => {
      if (
        path === writing?.path ||
        (path === pushing?.path && pushing.inputRevision !== textRevision)
      )
        return
      cancelText()
      draft.value = filters.value.query
    },
    { flush: 'sync' },
  )

  onScopeDispose(() => {
    disposed = true
    cancelText()
    removeGuard()
    removeHistoryListener()
  })

  return {
    filters,
    draftQuery: computed(() => draft.value),
    options: engine.options,
    results,
    changeFilter,
    setText,
    setSort,
    setView,
    modeLocation,
    clear,
  }
}

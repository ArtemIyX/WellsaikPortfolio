import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { normalizeSearchQuery, projectSearch, type SearchResponse } from '@/features/search/searchService'

type SearchState =
  | { kind: 'idle' | 'pending' }
  | { kind: 'ready'; response: SearchResponse }
  | { kind: 'error'; failures: number }

const searchDelayMs = 120

export function useShellSearch(open: Readonly<Ref<boolean>>, routePath: () => string) {
  const text = ref('')
  const query = computed(() => normalizeSearchQuery(text.value))
  const state = shallowRef<SearchState>({ kind: 'idle' })
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  function stop() {
    generation += 1
    clearTimeout(timer)
    timer = undefined
    state.value = { kind: 'idle' }
  }

  function start(value: string, failures: number, delay: number) {
    const attempt = ++generation
    const raw = text.value
    clearTimeout(timer)
    state.value = { kind: 'pending' }

    async function run() {
      timer = undefined
      try {
        const response = projectSearch.searchReady(raw) ?? await projectSearch.search(raw)
        if (attempt !== generation) return
        state.value = response.query === value
          ? { kind: 'ready', response }
          : { kind: 'error', failures: failures + 1 }
      } catch {
        if (attempt === generation) state.value = { kind: 'error', failures: failures + 1 }
      }
    }

    timer = setTimeout(() => { void run() }, delay)
  }

  watch([open, query, routePath], ([active, value, path], previous) => {
    stop()
    if (active && value && (!previous.length || path === previous[2])) {
      start(value, 0, searchDelayMs)
    }
  }, { flush: 'sync', immediate: true })

  function retry() {
    if (open.value && query.value && state.value.kind === 'error') {
      start(query.value, state.value.failures, 0)
    }
  }

  onScopeDispose(stop)

  return { text, query, state, retry, stop }
}
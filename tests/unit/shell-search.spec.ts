import { effectScope, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SearchResponse } from '@/features/search/searchService'
import { useShellSearch } from '@/app/shell/useShellSearch'

const service = vi.hoisted(() => ({
  search: vi.fn<(query: string) => Promise<SearchResponse>>(),
  searchReady: vi.fn<(query: string) => SearchResponse | undefined>(),
}))

vi.mock('@/features/search/searchService', () => ({
  projectSearch: service,
  normalizeSearchQuery: (value: string) => value.normalize('NFKC').trim().toLowerCase(),
}))

function response(query: string, ids: string[] = []): SearchResponse {
  return { query, projectIds: ids, hits: ids.map((id) => ({ id })) }
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {}
  const promise = new Promise<T>((settle) => { resolve = settle })
  return { promise, resolve }
}

function setup() {
  const scope = effectScope()
  const open = ref(true)
  const route = ref('/')
  const search = scope.run(() => useShellSearch(open, () => route.value))
  if (!search) throw new Error('Expected an active search scope')
  return { ...search, scope, open, route }
}

describe('shell search requests', () => {
  let dialog: ReturnType<typeof setup>

  beforeEach(() => {
    vi.useFakeTimers()
    service.search.mockReset()
    service.searchReady.mockReset()
    dialog = setup()
  })

  afterEach(() => {
    dialog.scope.stop()
    vi.useRealTimers()
  })

  it('debounces typing and only publishes the latest result', async () => {
    const earlier = deferred<SearchResponse>()
    const later = deferred<SearchResponse>()
    service.search.mockReturnValueOnce(earlier.promise).mockReturnValueOnce(later.promise)

    dialog.text.value = 'R'
    await vi.advanceTimersByTimeAsync(80)
    dialog.text.value = 'Render'
    await vi.advanceTimersByTimeAsync(119)
    expect(service.search).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(service.search).toHaveBeenLastCalledWith('Render')
    dialog.text.value = 'UE5'
    await vi.advanceTimersByTimeAsync(120)
    expect(service.search).toHaveBeenLastCalledWith('UE5')

    later.resolve(response('ue5', ['newer']))
    await Promise.resolve()
    earlier.resolve(response('render', ['older']))
    await Promise.resolve()
    expect(dialog.state.value).toEqual({ kind: 'ready', response: response('ue5', ['newer']) })
  })

  it('ignores work completed after the dialog closes or the route changes', async () => {
    const closed = deferred<SearchResponse>()
    const left = deferred<SearchResponse>()
    service.search.mockReturnValueOnce(closed.promise).mockReturnValueOnce(left.promise)

    dialog.text.value = 'closed'
    await vi.advanceTimersByTimeAsync(120)
    dialog.open.value = false
    closed.resolve(response('closed', ['old']))
    await Promise.resolve()
    expect(dialog.state.value).toEqual({ kind: 'idle' })

    dialog.text.value = 'leaving'
    dialog.open.value = true
    await vi.advanceTimersByTimeAsync(120)
    dialog.route.value = '/contacts/'
    left.resolve(response('leaving', ['old']))
    await Promise.resolve()
    expect(dialog.state.value).toEqual({ kind: 'idle' })
  })

  it('recovers explicitly after repeated errors and settles an actual zero count', async () => {
    service.search
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(response('none'))

    dialog.text.value = 'none'
    await vi.advanceTimersByTimeAsync(120)
    expect(dialog.state.value).toEqual({ kind: 'error', failures: 1 })

    dialog.retry()
    expect(dialog.state.value).toEqual({ kind: 'pending' })
    await vi.advanceTimersByTimeAsync(0)
    expect(dialog.state.value).toEqual({ kind: 'error', failures: 2 })

    dialog.retry()
    await vi.advanceTimersByTimeAsync(0)
    expect(dialog.state.value).toEqual({ kind: 'ready', response: response('none') })
  })

  it('keeps suggestions idle and uses a ready response without loading another index', async () => {
    dialog.text.value = '   '
    await vi.advanceTimersByTimeAsync(120)
    expect(dialog.state.value).toEqual({ kind: 'idle' })
    expect(service.search).not.toHaveBeenCalled()

    service.searchReady.mockReturnValue(response('c++', ['project']))
    dialog.text.value = ' C++ '
    await vi.advanceTimersByTimeAsync(120)
    expect(service.search).not.toHaveBeenCalled()
    expect(dialog.state.value).toEqual({ kind: 'ready', response: response('c++', ['project']) })
  })
})
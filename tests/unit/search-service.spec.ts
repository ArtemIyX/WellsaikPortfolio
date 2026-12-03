// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { SearchDocument } from '../../src/domain/content/search-document'
import {
  createSearchService,
  normalizeSearchQuery,
  projectSearch,
  searchInitializationTimeoutMs,
} from '../../src/features/search/searchService'
import type { SearchIndexFactory } from '../../src/features/search/types'

const fixture: SearchDocument = {
  id: 'fixture-search',
  title: 'Fixture search',
  summary: 'A generated test record.',
  categories: 'Utilities',
  technologies: 'C++',
  tags: '',
  body: 'Approved fixture text.',
  categoryIds: ['utilities'],
  technologyIds: ['cpp'],
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {}
  let reject: (reason: Error) => void = () => {}
  const promise = new Promise<T>((success, failure) => {
    resolve = success
    reject = failure
  })
  return { promise, resolve, reject }
}

describe('lazy project search service', () => {
  it('keeps index and corpus dormant for empty and punctuation-only input', async () => {
    const loadDocuments = vi.fn<() => Promise<unknown>>(async () => [fixture])
    const loadIndexFactory = vi.fn<() => Promise<SearchIndexFactory>>()
    const service = createSearchService(loadDocuments, loadIndexFactory)

    expect(service.searchReady('useful')).toBeUndefined()
    expect(await service.search(' ')).toEqual({ query: '', projectIds: [], hits: [] })
    expect(await service.search('???')).toEqual({ query: '???', projectIds: [], hits: [] })
    expect(loadDocuments).not.toHaveBeenCalled()
    expect(loadIndexFactory).not.toHaveBeenCalled()
  })

  it('deduplicates initialization and serves a different query synchronously after warming', async () => {
    const documents = deferred<unknown>()
    const searched = vi.fn<(query: string) => readonly { id: string }[]>((query) =>
      query === 'none' ? [] : [{ id: fixture.id }],
    )
    const factory = vi.fn<SearchIndexFactory>(() => ({ search: searched }))
    const loadIndexFactory = vi.fn<() => Promise<SearchIndexFactory>>(async () => factory)
    const loadDocuments = vi.fn<() => Promise<unknown>>(() => documents.promise)
    const service = createSearchService(loadDocuments, loadIndexFactory)
    const pending = Promise.all([service.search('first'), service.search('second')])
    await Promise.resolve()
    expect(loadDocuments).toHaveBeenCalledTimes(1)
    expect(loadIndexFactory).toHaveBeenCalledTimes(1)
    documents.resolve([fixture])

    expect((await pending).map(({ query }) => query)).toEqual(['first', 'second'])
    expect(factory).toHaveBeenCalledTimes(1)
    expect(service.searchReady('warm')?.projectIds).toEqual([fixture.id])
    await service.search('warm')
    expect(searched.mock.calls.filter(([query]) => query === 'warm')).toHaveLength(1)
    expect(service.searchReady('none')).toEqual({ query: 'none', projectIds: [], hits: [] })
  })

  it.each([
    { name: 'duplicate', ids: undefined, records: [fixture, fixture] },
    { name: 'unknown', ids: new Set(['other']), records: [fixture] },
    { name: 'missing', ids: new Set([fixture.id, 'missing']), records: [fixture] },
    { name: 'malformed', ids: undefined, records: [{ ...fixture, technologies: {} }] },
  ])(
    'rejects $name generated corpus records before index construction',
    async ({ ids, records }) => {
      const factory = vi.fn<SearchIndexFactory>(() => ({ search: () => [] }))
      const service = createSearchService(
        async () => records,
        async () => factory,
        { knownProjectIds: ids },
      )
      await expect(service.search('fixture')).rejects.toThrow('Invalid generated')
      expect(factory).not.toHaveBeenCalled()
      expect(service.searchReady('fixture')).toBeUndefined()
    },
  )

  it('clears failed initialization and retries both actual resources', async () => {
    const factory = vi.fn<SearchIndexFactory>(() => ({ search: () => [{ id: fixture.id }] }))
    const loadDocuments = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(new Error('Fixture chunk failed'))
      .mockResolvedValueOnce([fixture])
    const loadIndexFactory = vi.fn<() => Promise<SearchIndexFactory>>(async () => factory)

    const service = createSearchService(loadDocuments, loadIndexFactory)
    await expect(service.search('fixture')).rejects.toThrow('Fixture chunk failed')
    expect(await service.search('fixture')).toMatchObject({ projectIds: [fixture.id] })
    expect(loadDocuments).toHaveBeenCalledTimes(2)
    expect(loadIndexFactory).toHaveBeenCalledTimes(2)
  })

  it('evicts a timed-out attempt and keeps a warm retry when the obsolete corpus settles', async () => {
    vi.useFakeTimers()
    try {
      const stalled = deferred<unknown>()
      const factory = vi.fn<SearchIndexFactory>((entries) => ({
        search: () => entries.map(({ id }) => ({ id })),
      }))
      const loadDocuments = vi
        .fn<() => Promise<unknown>>()
        .mockReturnValueOnce(stalled.promise)
        .mockResolvedValueOnce([fixture])
      const service = createSearchService(loadDocuments, async () => factory)
      const pending = Promise.allSettled([
        service.search('fixture'),
        service.search('also fixture'),
      ])
      await vi.advanceTimersByTimeAsync(searchInitializationTimeoutMs)
      const outcomes = await pending
      expect(outcomes.every(({ status }) => status === 'rejected')).toBe(true)
      expect(await service.search('fixture')).toMatchObject({ projectIds: [fixture.id] })
      stalled.resolve([{ ...fixture, id: 'old-fixture' }])
      await stalled.promise
      expect(service.searchReady('new query')?.projectIds).toEqual([fixture.id])
      expect(factory).toHaveBeenCalledTimes(1)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('preserves the query identity when admitted code points expand under Unicode normalization', async () => {
    const value = 'ﬃ'.repeat(120)
    const service = createSearchService(
      async () => [fixture],
      async () => () => ({ search: () => [] }),
    )
    const result = await service.search(value)
    expect(result.query).toBe(normalizeSearchQuery(value))
    expect(result.query).toHaveLength(360)
  })

  it('uses the real generated project corpus and does not index rejected private material', async () => {
    const approved = await projectSearch.search('visual comparison interface')
    expect(approved.projectIds).toEqual(['fixture-visualizer'])
    const aliases = await projectSearch.search('Ｃ＋＋')
    expect(aliases.projectIds).toContain('fixture-renderer')
    expect(projectSearch.searchReady('private test marker')?.projectIds).toEqual([])
  })
})

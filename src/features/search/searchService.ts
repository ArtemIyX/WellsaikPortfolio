import { catalog } from '@/domain/content/catalog'
import type { Technology } from '@/domain/content/schema'
import type { SearchDocument } from '@/domain/content/search-document'
import { limitProjectQueryInput } from '@/router/project-query'
import { normalizeSearchQuery, searchTokens } from './searchTokens'
import type { SearchIndex, SearchIndexFactory, SearchResponse } from './types'

export { normalizeSearchQuery } from './searchTokens'
export type { SearchHit, SearchResponse } from './types'

export const searchInitializationTimeoutMs = 8_000
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

interface SearchServiceOptions {
  technologies?: readonly Technology[]
  knownProjectIds?: ReadonlySet<string>
  timeoutMs?: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 80 && idPattern.test(value)
}

function idList(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every(validId)
}

function isDocument(value: unknown): value is SearchDocument {
  return (
    isRecord(value) &&
    validId(value.id) &&
    typeof value.title === 'string' &&
    value.title.trim().length > 0 &&
    typeof value.summary === 'string' &&
    typeof value.categories === 'string' &&
    typeof value.technologies === 'string' &&
    typeof value.tags === 'string' &&
    typeof value.body === 'string' &&
    idList(value.categoryIds) &&
    idList(value.technologyIds)
  )
}

function checkedDocuments(
  value: unknown,
  knownIds?: ReadonlySet<string>,
): readonly SearchDocument[] {
  if (!Array.isArray(value) || (knownIds && value.length !== knownIds.size)) {
    throw new Error('Invalid generated search documents')
  }

  const ids = new Set<string>()
  const documents: SearchDocument[] = []
  for (const document of value) {
    if (!isDocument(document) || ids.has(document.id) || (knownIds && !knownIds.has(document.id))) {
      throw new Error('Invalid generated project search entry')
    }
    ids.add(document.id)
    documents.push(document)
  }
  return documents
}

async function loadFactory(): Promise<SearchIndexFactory> {
  const { createSearchIndex } = await import('./searchIndex')
  return createSearchIndex
}

export function createSearchService(
  loadDocuments: () => Promise<unknown>,
  loadIndexFactory: () => Promise<SearchIndexFactory> = loadFactory,
  {
    technologies = [],
    knownProjectIds,
    timeoutMs = searchInitializationTimeoutMs,
  }: SearchServiceOptions = {},
) {
  let index: SearchIndex | undefined
  let pending: Promise<SearchIndex> | undefined
  let latest: SearchResponse | undefined

  function initialize(): Promise<SearchIndex> {
    if (index) return Promise.resolve(index)
    if (pending) return pending

    let timer: ReturnType<typeof setTimeout> | undefined
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('Project search could not finish loading')),
        timeoutMs,
      )
    })

    const resources = Promise.all([
      Promise.resolve().then(loadDocuments),
      Promise.resolve().then(loadIndexFactory),
    ])
    const attempt = Promise.race([resources, deadline])
      .then(([raw, createIndex]) => {
        index = createIndex(checkedDocuments(raw, knownProjectIds), technologies)
        return index
      })
      .finally(() => {
        clearTimeout(timer)
        if (pending === attempt) pending = undefined
      })

    pending = attempt
    return attempt
  }

  function run(query: string, activeIndex: SearchIndex): SearchResponse {
    if (latest?.query === query) return latest
    const hits = activeIndex.search(query)
    latest = { query, projectIds: hits.map(({ id }) => id), hits }
    return latest
  }

  function admittedQuery(text: string) {
    return normalizeSearchQuery(limitProjectQueryInput(text.trim()))
  }

  function searchReady(text: string): SearchResponse | undefined {
    const query = admittedQuery(text)
    if (!searchTokens(query).length) return { query, projectIds: [], hits: [] }
    return index ? run(query, index) : undefined
  }

  async function search(text: string): Promise<SearchResponse> {
    const available = searchReady(text)
    if (available) return available
    return run(admittedQuery(text), await initialize())
  }

  return { search, searchReady }
}

export const projectSearch = createSearchService(
  () => import('@content/search-documents.json').then((module) => module.default),
  loadFactory,
  {
    technologies: catalog.technologies,
    knownProjectIds: new Set(catalog.projects.map(({ id }) => id)),
  },
)

import type { Technology } from '@/domain/content/schema'
import type { SearchDocument } from '@/domain/content/search-document'

export interface SearchHit {
  id: string
  excerpt?: string
}

export interface SearchResponse {
  query: string
  projectIds: readonly string[]
  hits: readonly SearchHit[]
}

export interface SearchIndex {
  search(query: string): readonly SearchHit[]
}

export type SearchIndexFactory = (
  documents: readonly SearchDocument[],
  technologies: readonly Technology[],
) => SearchIndex

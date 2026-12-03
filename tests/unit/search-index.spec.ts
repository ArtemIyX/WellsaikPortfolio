// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Technology } from '../../src/domain/content/schema'
import type { SearchDocument } from '../../src/domain/content/search-document'
import { createSearchIndex } from '../../src/features/search/searchIndex'

function document(id: string, fields: Partial<SearchDocument> = {}): SearchDocument {
  return {
    id,
    title: 'Search fixture ' + id,
    summary: '',
    categories: '',
    technologies: '',
    tags: '',
    body: '',
    categoryIds: ['test-category'],
    technologyIds: [],
    ...fields,
  }
}

function technology(id: string, label: string, aliases: string[] = []): Technology {
  return { id, label, aliases, kind: 'tool' }
}

describe('local project search ranking', () => {
  it('promotes an exact title and weights technology, category, tags and summary above body', () => {
    const index = createSearchIndex(
      [
        document('body', { body: 'Pipeline' }),
        document('summary', { summary: 'Pipeline' }),
        document('tag', { tags: 'Pipeline' }),
        document('technology', { technologies: 'Pipeline' }),
        document('category', { categories: 'Pipeline' }),
        document('exact', { title: 'Pipeline' }),
      ],
      [],
    )

    expect(index.search(' pipeline ').map(({ id }) => id)).toEqual([
      'exact',
      'category',
      'technology',
      'summary',
      'tag',
      'body',
    ])
  })

  it('breaks equal-score matches by stable project ID independent of index order', () => {
    const entries = [
      document('zeta', { title: 'Shared title', summary: 'Fixture orthogonal text' }),
      document('alpha', { title: 'Shared title', summary: 'Fixture orthogonal text' }),
      document('beta', { title: 'Shared title', summary: 'Fixture orthogonal text' }),
    ]
    const first = createSearchIndex(entries, []).search('orthogo')
    expect(first.map(({ id }) => id)).toEqual(['alpha', 'beta', 'zeta'])
    expect(createSearchIndex([...entries].reverse(), []).search('orthogo')).toEqual(first)
  })

  it('supports AND prefix matches across fields and fuzzy matching for ordinary long terms', () => {
    const index = createSearchIndex(
      [
        document('matching', { title: 'Deferred renderer', body: 'Rasterization pipeline' }),
        document('irrelevant', { title: 'Deferred application', body: 'State synchronization' }),
      ],
      [],
    )

    expect(index.search('defer pipeline').map(({ id }) => id)).toEqual(['matching'])
    expect(index.search('rastorization').map(({ id }) => id)).toEqual(['matching'])
    expect(index.search('raster unrelated')).toEqual([])
    expect(index.search('')).toEqual([])
    expect(index.search('???')).toEqual([])
  })

  it('maps unambiguous technology aliases in both directions and keeps C, C++, C#, UE4 and UE5 distinct', () => {
    const technologies = [
      technology('c', 'C'),
      technology('cpp', 'C++', ['CPlusPlus']),
      technology('c-sharp', 'C#', ['CSharp']),
      technology('ue4', 'Unreal Engine 4', ['UE4']),
      technology('ue5', 'Unreal Engine 5', ['UE5']),
    ]
    const index = createSearchIndex(
      [
        document('plain-c', { technologies: 'C' }),
        document('cpp', { body: 'Built with CPlusPlus' }),
        document('sharp', { body: 'C# editor' }),
        document('old-engine', { body: 'UE4 workspace' }),
        document('engine-alias', { body: 'UE5 workspace' }),
        document('engine-full', { title: 'Unreal Engine 5' }),
      ],
      technologies,
    )
    const ids = (query: string) => index.search(query).map(({ id }) => id)

    expect(ids('C')).toEqual(['plain-c'])
    expect(ids('Ｃ＋＋')).toEqual(['cpp'])
    expect(ids('CSharp')).toEqual(['sharp'])
    expect(ids('Ｃ＃')).toEqual(['sharp'])
    expect(ids('UE4')).toEqual(['old-engine'])
    expect(ids('unreal engine 5')).toEqual(['engine-full', 'engine-alias'])
    expect(ids('ＵＥ５')).toEqual(['engine-full', 'engine-alias'])
    expect(ids('ue6')).toEqual([])
  })

  it('leaves shared spellings as literal tokens and avoids merging unrelated technologies', () => {
    const technologies = [
      technology('service-a', 'Service Alpha', ['shared']),
      technology('service-b', 'Service Beta', ['shared']),
    ]
    const index = createSearchIndex(
      [
        document('alpha', { technologies: 'Service Alpha' }),
        document('beta', { technologies: 'Service Beta' }),
        document('literal', { body: 'Generic shared fixture' }),
      ],
      technologies,
    )
    expect(index.search('shared').map(({ id }) => id)).toEqual(['literal'])
    expect(index.search('Service Beta').map(({ id }) => id)).toEqual(['beta'])
  })

  it('uses a bounded plain-text excerpt around a late approved body match', () => {
    const index = createSearchIndex(
      [
        document('body-hit', {
          summary: 'Approved fixture summary',
          body:
            'Earlier descriptive paragraph. '.repeat(28) +
            'The triangulation step combines cell data. ' +
            'Later approved details. '.repeat(12),
        }),
        document('title-only', { title: 'Other entry' }),
      ],
      [],
    )

    const hit = index.search('triangulation')[0]
    expect(hit?.excerpt).toContain('triangulation step')
    expect(hit?.excerpt?.startsWith('…')).toBe(true)
    expect(Array.from(hit?.excerpt ?? '').length).toBeLessThanOrEqual(156)
    expect(hit?.excerpt).not.toContain('<mark>')
    expect(index.search('Other entry')).toEqual([{ id: 'title-only' }])
  })
})

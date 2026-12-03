// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ProjectSummary } from '../../src/domain/content/catalog-types'
import {
  createProjectFilterEngine,
  tokenizeProjectSearch,
} from '../../src/features/projects/projectFilters'
import { sortProjects } from '../../src/features/projects/projectSort'
import { parseProjectQuery, type ProjectQuery } from '../../src/router/project-query'

const now = 2026 * 12 + 8

function project(id: string, fields: Partial<ProjectSummary> = {}): ProjectSummary {
  return {
    id,
    title: id,
    summary: 'Synthetic unit test project.',
    kind: 'library',
    disclosure: 'public',
    categoryIds: ['tools'],
    technologyIds: [],
    tags: [],
    related: [],
    roleIds: [],
    ...fields,
  }
}

const cases = {
  categories: [
    { id: 'tools', label: 'Engineering tools', order: 2 },
    { id: 'rendering', label: 'Rendering', order: 1 },
  ],
  technologies: [
    { id: 'cpp', label: 'C++', kind: 'language' as const },
    { id: 'c-sharp', label: 'C#', kind: 'language' as const, aliases: ['csharp'] },
    { id: 'unreal', label: 'Unreal Engine', kind: 'engine' as const, aliases: ['UE5'] },
  ],
  projects: [
    project('render', {
      title: 'Renderer',
      categoryIds: ['rendering'],
      technologyIds: ['cpp', 'unreal'],
      featuredOrder: 1,
      status: 'released',
    }),
    project('brush', {
      title: 'Brush',
      technologyIds: ['c-sharp'],
      featuredOrder: 0,
      status: 'prototype',
    }),
    project('converter', { title: 'Converter', technologyIds: ['cpp'], tags: ['Résumé'] }),
    project('runtime', {
      title: 'Runtime',
      categoryIds: ['rendering'],
      kind: 'application',
      status: 'maintained',
    }),
  ],
}

const engine = createProjectFilterEngine(cases)
const defaults = parseProjectQuery({}, engine.queryOptions)

function matching(overrides: Partial<ProjectQuery> = {}) {
  return engine.match({ ...defaults, ...overrides }, now)
}

describe('project filtering', () => {
  it('uses one set of results and applies OR within each dimension and AND across dimensions', () => {
    const results = matching({
      categoryIds: ['rendering', 'tools'],
      technologyIds: ['cpp', 'c-sharp'],
      kinds: ['library', 'application'],
      statuses: ['prototype', 'released'],
    })
    expect(results.matching.map(({ id }) => id)).toEqual(['brush', 'render'])
    expect(results.featured).toEqual(results.matching)
    expect(results.other).toEqual([])
    expect(results.hasActiveFilters).toBe(true)
    expect(results.count).toBe(2)
    expect(matching({ categoryIds: ['rendering'], technologyIds: ['c-sharp'] }).count).toBe(0)
  })

  it('splits matching authored selections from every other result without changing filter parity', () => {
    const results = matching({ technologyIds: ['cpp'] })
    expect(results.matching.map(({ id }) => id)).toEqual(['render', 'converter'])
    expect(results.featured.map(({ id }) => id)).toEqual(['render'])
    expect(results.other.map(({ id }) => id)).toEqual(['converter'])
    expect(matching({ view: 'explorer', technologyIds: ['cpp'] })).toEqual(results)
    expect(matching({ view: 'graph', technologyIds: ['cpp'] })).toEqual(results)
    expect(matching().hasActiveFilters).toBe(false)
    expect(matching({ sort: 'recent' }).hasActiveFilters).toBe(false)
  })

  it('offers only real kinds/status and excludes unknown status under an explicit filter', () => {
    expect(engine.options.categories.map(({ id }) => id)).toEqual(['rendering', 'tools'])
    expect(engine.options.kinds).toEqual(['application', 'library'])
    expect(engine.options.statuses).toEqual(['maintained', 'prototype', 'released'])
    const parsed = parseProjectQuery(
      { kind: 'research', status: ['released', 'archived'] },
      engine.queryOptions,
    )
    expect(parsed.kinds).toEqual([])
    expect(parsed.statuses).toEqual(['released'])
    expect(engine.match(parsed, now).matching.map(({ id }) => id)).toEqual(['render'])
  })

  it('matches Unicode-normalized metadata prefixes and preserves C++, C# and UE5 tokens', () => {
    expect(tokenizeProjectSearch('  Ｃ＋＋ Ｃ＃ ＵＥ５ Résumé  ')).toEqual([
      'c++',
      'c#',
      'ue5',
      'résumé',
    ])
    expect(matching({ query: 'Ｃ＋＋ ｕｅ５' }).matching.map(({ id }) => id)).toEqual(['render'])
    expect(matching({ query: 'csharp' }).matching.map(({ id }) => id)).toEqual(['brush'])
    expect(matching({ query: 'C#' }).matching.map(({ id }) => id)).toEqual(['brush'])
    expect(matching({ query: 'réSU' }).matching.map(({ id }) => id)).toEqual(['converter'])
    expect(matching({ query: 'ENGINEERING TOOL C++' }).matching.map(({ id }) => id)).toEqual([
      'converter',
    ])
    expect(matching({ query: '??' }).count).toBe(0)
  })

  it('accepts ranked IDs only for their query while honoring facets and explicit sort', () => {
    const ranking = {
      query: ' AUTHORED Markdown ',
      projectIds: ['runtime', 'render', 'converter', 'converter', 'unregistered'],
    }
    const filters = { ...defaults, query: 'authored markdown', technologyIds: ['cpp'] }
    expect(engine.match(filters, now, ranking).matching.map(({ id }) => id)).toEqual([
      'render',
      'converter',
    ])
    expect(
      engine.match({ ...filters, sort: 'title-asc' }, now, ranking).matching.map(({ id }) => id),
    ).toEqual(['converter', 'render'])
    expect(
      engine.match({ ...defaults, query: 'C#' }, now, ranking).matching.map(({ id }) => id),
    ).toEqual(['brush'])
    expect(engine.match(defaults, now, ranking).count).toBe(cases.projects.length)
  })
})

describe('project sorting', () => {
  it('uses authored feature ranks then English title order and exact IDs for ties', () => {
    const source = [
      project('title-20', { title: 'Item 20' }),
      project('alpha-2', { title: 'Álpha' }),
      project('title-2', { title: 'Item 2' }),
      project('alpha-1', { title: 'Alpha' }),
      project('featured-b', { title: 'Beta', featuredOrder: 1 }),
      project('featured-a', { title: 'Zeta', featuredOrder: 0 }),
    ]
    expect(sortProjects(source, 'featured', now).map(({ id }) => id)).toEqual([
      'featured-a',
      'featured-b',
      'alpha-1',
      'alpha-2',
      'title-2',
      'title-20',
    ])
    expect(sortProjects(source, 'title-asc', now).map(({ id }) => id)).toEqual([
      'alpha-1',
      'alpha-2',
      'featured-b',
      'title-2',
      'title-20',
      'featured-a',
    ])
    expect(source[0]?.id).toBe('title-20')
  })

  it('uses the authored end then start, known precision, and injected present for ongoing dates', () => {
    const source = [
      project('unknown', { title: 'A project' }),
      project('year-only', {
        period: { end: { kind: 'ended', date: { precision: 'year', value: '2025' } } },
      }),
      project('fallback-start', {
        period: { start: { precision: 'month', value: '2025-01' }, end: { kind: 'ended' } },
      }),
      project('actual-end', {
        period: {
          start: { precision: 'year', value: '2020' },
          end: { kind: 'ended', date: { precision: 'month', value: '2025-11' } },
        },
      }),
      project('closed-current', {
        period: { end: { kind: 'ended', date: { precision: 'month', value: '2026-03' } } },
      }),
      project('ongoing', { period: { end: { kind: 'ongoing' } } }),
    ]
    expect(sortProjects(source, 'recent', now).map(({ id }) => id)).toEqual([
      'ongoing',
      'closed-current',
      'actual-end',
      'fallback-start',
      'year-only',
      'unknown',
    ])
    expect(sortProjects(source, 'recent', 2025 * 12).map(({ id }) => id)).toEqual([
      'closed-current',
      'actual-end',
      'fallback-start',
      'ongoing',
      'year-only',
      'unknown',
    ])
  })
})

// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ProjectSummary } from '../../src/domain/content/catalog-types'
import { orderProjects } from '../../src/features/projects/projectSort'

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

describe('project ordering', () => {
  it('uses authored feature ranks then English title order and exact IDs for ties', () => {
    const source = [
      project('title-20', { title: 'Item 20' }),
      project('alpha-2', { title: 'Álpha' }),
      project('title-2', { title: 'Item 2' }),
      project('alpha-1', { title: 'Alpha' }),
      project('featured-b', { title: 'Beta', featuredOrder: 1 }),
      project('featured-a', { title: 'Zeta', featuredOrder: 0 }),
    ]
    expect(orderProjects(source).map(({ id }) => id)).toEqual([
      'featured-a',
      'featured-b',
      'alpha-1',
      'alpha-2',
      'title-2',
      'title-20',
    ])
    expect(source[0]?.id).toBe('title-20')
  })
})

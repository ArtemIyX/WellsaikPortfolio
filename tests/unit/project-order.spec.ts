// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ProjectSummary } from '../../src/domain/content/catalog-types'
import { orderProjectList, orderProjects } from '../../src/features/projects/projectSort'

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
  it('orders List by exact weight and keeps the old list order for ties', () => {
    const source = [
      project('low'),
      project('rockbelt', { gridImportance: 7 }),
      project('native-web-unreal', { gridImportance: 2.5 }),
      project('almost-medium', { gridImportance: 2.49 }),
      project('voxel-land-unreal', { gridImportance: 2.5 }),
      project('classic', { gridImportance: 10 }),
      project('another-classic', { gridImportance: 10 }),
    ]
    expect(orderProjectList(source).map(({ id }) => id)).toEqual([
      'classic', 'another-classic', 'rockbelt', 'voxel-land-unreal', 'native-web-unreal', 'almost-medium', 'low',
    ])
    expect(source[0]?.id).toBe('low')
  })

  it('places Voxel Land directly after Crypto Wallet without relying on RockBelt', () => {
    const source = [
      project('actor-pool-unreal', { gridImportance: 2.5 }),
      project('native-web-unreal', { gridImportance: 2.5 }),
      project('swiss-tech-capital-mobile-app', { gridImportance: 5 }),
      project('voxel-land-unreal', { gridImportance: 2.5 }),
    ]
    expect(orderProjectList(source).map(({ id }) => id)).toEqual([
      'swiss-tech-capital-mobile-app', 'voxel-land-unreal', 'native-web-unreal', 'actor-pool-unreal',
    ])
  })
})

// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ProjectSummary } from '../../src/domain/content/catalog-types'
import {
  buildProjectGraph,
  filterProjectGraph,
  type GraphNode,
} from '../../src/features/projects/graph/graphModel'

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
    roleIds: [],
    related: [],
    ...fields,
  }
}

const authored = {
  categories: [
    { id: 'tools', label: 'Tools', order: 1 },
    { id: 'rendering', label: 'Rendering', order: 10, graphOrder: 0 },
    { id: 'unused', label: 'Unused category', order: 2 },
  ],
  technologies: [
    { id: 'cpp', label: 'C++', kind: 'language' as const },
    { id: 'webgl', label: 'WebGL', kind: 'library' as const },
    { id: 'unused', label: 'Unused technology', kind: 'library' as const },
  ],
  projects: [
    project('beta', {
      technologyIds: ['cpp'],
      related: [{ targetProjectId: 'alpha', kind: 'related-to' }],
    }),
    project('alpha', {
      title: '𝒜'.repeat(48),
      categoryIds: ['tools', 'rendering'],
      technologyIds: ['cpp', 'webgl'],
      related: [
        { targetProjectId: 'beta', kind: 'related-to', label: 'Shared author context' },
        { targetProjectId: 'beta', kind: 'depends-on' },
        { targetProjectId: 'beta', kind: 'part-of' },
        { targetProjectId: 'alpha', kind: 'part-of' },
        { targetProjectId: 'absent', kind: 'related-to' },
      ],
    }),
  ],
}

function node(model: { nodes: readonly GraphNode[] }, id: string) {
  const match = model.nodes.find((entry) => entry.id === id)
  if (!match) throw new Error('Expected graph node ' + id)
  return match
}

function centerDistance(first: GraphNode, second: GraphNode) {
  return Math.hypot(
    first.position.x + first.width / 2 - second.position.x - second.width / 2,
    first.position.y + first.height / 2 - second.position.y - second.height / 2,
  )
}

function intersects(first: GraphNode, second: GraphNode) {
  return (
    first.position.x < second.position.x + second.width &&
    second.position.x < first.position.x + first.width &&
    first.position.y < second.position.y + second.height &&
    second.position.y < first.position.y + first.height
  )
}

describe('project graph model', () => {
  it('joins real project context and normalizes symmetric declared relationships', () => {
    const model = buildProjectGraph(authored)
    expect(model.nodes.map(({ id }) => id)).toEqual([
      'category:rendering',
      'category:tools',
      'project:alpha',
      'project:beta',
      'technology:cpp',
      'technology:webgl',
    ])
    expect(model.edges.map(({ source, target, kind }) => [kind, source, target])).toEqual([
      ['category', 'project:alpha', 'category:rendering'],
      ['category', 'project:alpha', 'category:tools'],
      ['category', 'project:beta', 'category:tools'],
      ['depends-on', 'project:alpha', 'project:beta'],
      ['part-of', 'project:alpha', 'project:beta'],
      ['related-to', 'project:alpha', 'project:beta'],
      ['technology', 'project:alpha', 'technology:cpp'],
      ['technology', 'project:alpha', 'technology:webgl'],
      ['technology', 'project:beta', 'technology:cpp'],
    ])
    expect(model.edges.find(({ kind }) => kind === 'related-to')?.label).toBe(
      'Shared author context',
    )
    expect(model.projectIdsByNode.get('category:tools')).toEqual(['alpha', 'beta'])
    expect(model.projectIdsByNode.get('technology:webgl')).toEqual(['alpha'])
    expect(model.projectIdsByNode.get('project:alpha')).toEqual(['alpha'])
  })

  it('uses the highest-priority category, preserves full labels and positions singleton technologies nearby', () => {
    const model = buildProjectGraph(authored)
    const alpha = node(model, 'project:alpha')
    const rendering = node(model, 'category:rendering')
    const tools = node(model, 'category:tools')
    expect(centerDistance(alpha, rendering)).toBeLessThan(centerDistance(alpha, tools))
    expect(centerDistance(alpha, node(model, 'technology:webgl'))).toBeLessThan(400)
    expect(alpha.label).toBe('𝒜'.repeat(48))
    expect(alpha.displayLabel).toBe('𝒜'.repeat(33) + '…')
  })

  it('keeps global positions through filtering and removes nonmatching graph context and edges', () => {
    const model = buildProjectGraph(authored)
    const filtered = filterProjectGraph(model, new Set(['beta', 'unknown']))
    expect(filtered.nodes.map(({ id }) => id)).toEqual([
      'category:tools',
      'project:beta',
      'technology:cpp',
    ])
    expect(filtered.matchingProjectCount).toBe(1)
    expect(filtered.edges).toHaveLength(2)
    expect(filtered.aggregate).toBe(false)
    expect(filtered.projectIdsByNode.get('technology:cpp')).toEqual(['beta'])
    expect(node(filtered, 'technology:cpp')).toMatchObject({ projectCount: 1 })
    for (const projected of filtered.nodes) {
      expect(projected.position).toBe(node(model, projected.id).position)
    }

    expect(filterProjectGraph(model, new Set())).toEqual({
      nodes: [],
      edges: [],
      projectIdsByNode: new Map(),
      aggregate: false,
      matchingProjectCount: 0,
      omittedCategoryCount: 0,
    })
  })

  it('produces the same layout from reordered catalog input', () => {
    const reversed = {
      categories: [...authored.categories].reverse(),
      technologies: [...authored.technologies].reverse(),
      projects: [...authored.projects].reverse().map((entry) => ({
        ...entry,
        categoryIds: [...entry.categoryIds].reverse(),
      })),
    }
    expect(buildProjectGraph(reversed)).toEqual(buildProjectGraph(authored))
  })

  it('fits a compact collision-free portrait shape for two short catalog clusters', () => {
    const model = buildProjectGraph({
      ...authored,
      projects: [
        project('alpha', { categoryIds: ['rendering'], technologyIds: ['cpp', 'webgl'] }),
        project('beta', { categoryIds: ['rendering'], technologyIds: ['webgl'] }),
        project('gamma', { technologyIds: ['cpp'] }),
        project('delta'),
      ],
    })
    const rendering = node(model, 'category:rendering')
    const tools = node(model, 'category:tools')
    expect(rendering.position.x).toBe(tools.position.x)
    expect(rendering.position.y).toBeLessThan(tools.position.y)

    const left = Math.min(...model.nodes.map(({ position }) => position.x))
    const right = Math.max(...model.nodes.map(({ position, width }) => position.x + width))
    const top = Math.min(...model.nodes.map(({ position }) => position.y))
    const bottom = Math.max(...model.nodes.map(({ position, height }) => position.y + height))
    expect(Math.min(320 / (right - left), 410 / (bottom - top))).toBeGreaterThan(0.38)
    model.nodes.forEach((current, index) => {
      expect(model.nodes.slice(index + 1).some((other) => intersects(current, other))).toBe(false)
    })
  })

  it('resolves dense collisions without overlapping node boxes', () => {
    const projects = Array.from({ length: 216 }, (_, index) =>
      project('p-' + index, {
        title: 'Wide synthetic layout specimen ' + index + ' with suffix',
        technologyIds: ['cpp', 'webgl'],
      }),
    )
    const model = buildProjectGraph({ ...authored, projects })
    expect(model.nodes).toHaveLength(219)
    let collisions = 0
    model.nodes.forEach((current, index) => {
      expect(Number.isFinite(current.position.x) && Number.isFinite(current.position.y)).toBe(true)
      for (const other of model.nodes.slice(index + 1)) {
        if (intersects(current, other)) collisions += 1
      }
    })
    expect(collisions).toBe(0)
  })
})

describe('project graph size limits', () => {
  it('keeps accurate overlapping category counts and never moves anchors in aggregate mode', () => {
    const projects = Array.from({ length: 304 }, (_, index) =>
      project('p-' + index, {
        categoryIds: index % 2 ? ['tools'] : ['tools', 'rendering'],
      }),
    )
    const model = buildProjectGraph({ ...authored, projects })
    const ids = new Set(projects.map(({ id }) => id))
    const aggregate = filterProjectGraph(model, ids)
    expect(aggregate.aggregate).toBe(true)
    expect(aggregate.matchingProjectCount).toBe(304)
    expect(aggregate.nodes).toHaveLength(2)
    expect(aggregate.edges).toEqual([])
    expect(node(aggregate, 'category:rendering')).toMatchObject({ projectCount: 152 })
    expect(node(aggregate, 'category:tools')).toMatchObject({ projectCount: 304 })
    expect(node(aggregate, 'category:tools').position).toBe(node(model, 'category:tools').position)
    expect(aggregate.projectIdsByNode.get('category:rendering')).toHaveLength(152)

    const partial = filterProjectGraph(model, ids, { maxNodes: 1 })
    expect(partial.nodes.map(({ id }) => id)).toEqual(['category:rendering'])
    expect(partial.omittedCategoryCount).toBe(1)
    expect(partial.matchingProjectCount).toBe(304)
    const narrowed = filterProjectGraph(model, new Set(['p-0', 'p-1']))
    expect(narrowed.aggregate).toBe(false)
    expect(narrowed.matchingProjectCount).toBe(2)
    expect(node(narrowed, 'project:p-0').position).toBe(node(model, 'project:p-0').position)
  })

  it('uses category aggregates when declared relationships exceed the edge limit', () => {
    const ids = Array.from({ length: 42 }, (_, index) => 'p-' + index)
    const projects = ids.map((id, index) =>
      project(id, {
        related: ids
          .slice(index + 1)
          .map((targetProjectId) => ({ kind: 'depends-on', targetProjectId })),
      }),
    )
    const model = buildProjectGraph({ ...authored, projects })
    expect(model.nodes.length).toBeLessThan(300)
    expect(model.edges.length).toBeGreaterThan(800)
    const aggregate = filterProjectGraph(model, new Set(ids))
    expect(aggregate.aggregate).toBe(true)
    expect(aggregate.nodes.map(({ id }) => id)).toEqual(['category:tools'])
    expect(aggregate.matchingProjectCount).toBe(42)
    expect(aggregate.edges).toEqual([])
  })
})

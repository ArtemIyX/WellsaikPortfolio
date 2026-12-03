import type { Category, Technology } from '@/domain/content/schema'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import { compareProjectIds } from '../projectSort'
import { layoutGraph } from './graphLayout'
import type {
  GraphContextNode,
  GraphEdge,
  GraphEdgeKind,
  GraphLimits,
  GraphNode,
  GraphNodeId,
  GraphPoint,
  GraphProjectNode,
  GraphProjection,
  ProjectGraphModel,
} from './graphTypes'

export type {
  GraphContextNode,
  GraphEdge,
  GraphEdgeKind,
  GraphLimits,
  GraphNode,
  GraphNodeId,
  GraphPoint,
  GraphProjectNode,
  GraphProjection,
  ProjectGraphModel,
} from './graphTypes'

interface GraphCatalog {
  categories: readonly Category[]
  technologies: readonly Technology[]
  projects: readonly ProjectSummary[]
}

const defaultLimits: GraphLimits = { maxNodes: 300, maxEdges: 800 }

function codePointOrder<T extends { id: string }>(a: T, b: T) {
  return compareProjectIds(a.id, b.id)
}

function categoryOrder(a: Category, b: Category) {
  return (
    (a.graphOrder ?? a.order) - (b.graphOrder ?? b.order) ||
    a.order - b.order ||
    codePointOrder(a, b)
  )
}

function nodeId(kind: GraphNode['kind'], entityId: string): GraphNodeId {
  return `${kind}:${entityId}`
}

function nodeGeometry(kind: GraphNode['kind'], label: string) {
  const characters = Array.from(label.slice(0, 94))
  const limit = 34
  const displayLabel =
    characters.length > limit ? characters.slice(0, limit - 1).join('') + '…' : label
  const textWidth = Math.min(characters.length, limit) * 7 + 34
  const min = kind === 'project' ? 176 : kind === 'category' ? 152 : 116
  const max = kind === 'project' ? 252 : kind === 'category' ? 236 : 204
  return {
    displayLabel,
    width: Math.min(max, Math.max(min, textWidth)),
    height: kind === 'project' ? 104 : kind === 'category' ? 72 : 54,
  }
}

function contextDraft(
  kind: GraphContextNode['kind'],
  entity: Category | Technology,
  projectCount: number,
) {
  return {
    id: nodeId(kind, entity.id),
    kind,
    entityId: entity.id,
    label: entity.label,
    projectCount,
    ...nodeGeometry(kind, entity.label),
  }
}

function projectDraft(project: ProjectSummary, technologyLabels: readonly string[]) {
  return {
    id: nodeId('project', project.id),
    kind: 'project' as const,
    entityId: project.id,
    label: project.title,
    summary: project.summary,
    technologyLabels,
    ...nodeGeometry('project', project.title),
  }
}

function addMembership(members: Map<string, string[]>, id: string, projectId: string) {
  const existing = members.get(id)
  if (existing) existing.push(projectId)
  else members.set(id, [projectId])
}

function positionOrThrow(positions: ReadonlyMap<GraphNodeId, GraphPoint>, id: GraphNodeId) {
  const point = positions.get(id)
  if (!point) throw new Error('Missing layout position for ' + id)
  return point
}

export function buildProjectGraph(content: GraphCatalog): ProjectGraphModel {
  const projects = [...content.projects].sort(codePointOrder)
  const categories = [...content.categories].sort(categoryOrder)
  const technologies = [...content.technologies].sort(codePointOrder)
  const validProjects = new Set(projects.map(({ id }) => id))
  const categoryRanks = new Map(categories.map(({ id }, index) => [id, index]))
  const technologyById = new Map(technologies.map((technology) => [technology.id, technology]))
  const categoryMembers = new Map<string, string[]>()
  const technologyMembers = new Map<string, string[]>()
  const primaryMembers = new Map<string, string[]>()
  const unplaced: string[] = []
  const edges = new Map<string, GraphEdge>()
  const projectNodes = new Map<string, Omit<GraphProjectNode, 'position'>>()

  function connect(kind: GraphEdgeKind, from: GraphNodeId, to: GraphNodeId, label?: string) {
    const [source, target] =
      kind === 'related-to' && compareProjectIds(from, to) > 0 ? [to, from] : [from, to]
    const id = kind + ':' + source + ':' + target
    if (!edges.has(id)) edges.set(id, { id, source, target, kind, ...(label ? { label } : {}) })
  }

  for (const project of projects) {
    const id = nodeId('project', project.id)
    const categoryIds = [...new Set(project.categoryIds)].filter((value) =>
      categoryRanks.has(value),
    )
    const primaryCategory = categoryIds.reduce<string | undefined>((primary, candidate) => {
      if (primary === undefined) return candidate
      return (categoryRanks.get(candidate) ?? Infinity) < (categoryRanks.get(primary) ?? Infinity)
        ? candidate
        : primary
    }, undefined)

    if (primaryCategory) addMembership(primaryMembers, primaryCategory, project.id)
    else unplaced.push(project.id)

    for (const categoryId of categoryIds) {
      addMembership(categoryMembers, categoryId, project.id)
      connect('category', id, nodeId('category', categoryId))
    }

    const technologyLabels: string[] = []
    for (const technologyId of new Set(project.technologyIds)) {
      const technology = technologyById.get(technologyId)
      if (!technology) continue
      technologyLabels.push(technology.label)
      addMembership(technologyMembers, technologyId, project.id)
      connect('technology', id, nodeId('technology', technologyId))
    }

    for (const relation of project.related) {
      const target = relation.targetProjectId
      if (target !== project.id && validProjects.has(target)) {
        connect(relation.kind, id, nodeId('project', target), relation.label)
      }
    }

    projectNodes.set(project.id, projectDraft(project, technologyLabels))
  }

  const categoryNodes = categories.flatMap((category) => {
    const members = categoryMembers.get(category.id)
    return members ? [contextDraft('category', category, members.length)] : []
  })
  const technologyNodes = technologies.flatMap((technology) => {
    const members = technologyMembers.get(technology.id)
    return members ? [contextDraft('technology', technology, members.length)] : []
  })

  function projectDrafts(projectIds: readonly string[]) {
    return projectIds.flatMap((id) => {
      const project = projectNodes.get(id)
      return project ? [project] : []
    })
  }

  const categoryLayout: {
    node?: (typeof categoryNodes)[number]
    projects: ReturnType<typeof projectDrafts>
  }[] = categoryNodes.map((node) => ({
    node,
    projects: projectDrafts(primaryMembers.get(node.entityId) ?? []),
  }))
  if (unplaced.length) categoryLayout.push({ projects: projectDrafts(unplaced) })
  const positions = layoutGraph(
    categoryLayout,
    technologyNodes.map((node) => ({
      node,
      projectIds: (technologyMembers.get(node.entityId) ?? []).map((id) => nodeId('project', id)),
    })),
  )

  const nodes: GraphNode[] = [...categoryNodes, ...projectNodes.values(), ...technologyNodes].map(
    (node) => ({ ...node, position: positionOrThrow(positions, node.id) }),
  )
  const projectIdsByNode = new Map<string, readonly string[]>()
  nodes.forEach((node) => {
    if (node.kind === 'project') projectIdsByNode.set(node.id, [node.entityId])
    else {
      const memberships = node.kind === 'category' ? categoryMembers : technologyMembers
      projectIdsByNode.set(node.id, memberships.get(node.entityId) ?? [])
    }
  })
  return { nodes, edges: [...edges.values()].sort(codePointOrder), projectIdsByNode }
}

function limit(value: number | undefined, fallback: number, min: number) {
  return value !== undefined && Number.isSafeInteger(value) ? Math.max(min, value) : fallback
}

export function filterProjectGraph(
  model: ProjectGraphModel,
  matchingProjectIds: ReadonlySet<string>,
  limits: Partial<GraphLimits> = {},
): GraphProjection {
  const maxNodes = limit(limits.maxNodes, defaultLimits.maxNodes, 1)
  const maxEdges = limit(limits.maxEdges, defaultLimits.maxEdges, 0)
  const projectIdsByNode = new Map<string, readonly string[]>()
  const nodes: GraphNode[] = []
  let matchingProjectCount = 0
  for (const node of model.nodes) {
    const members = model.projectIdsByNode.get(node.id) ?? []
    const matching = members.filter((id) => matchingProjectIds.has(id))
    if (!matching.length) continue

    projectIdsByNode.set(node.id, matching)
    if (node.kind === 'project') {
      matchingProjectCount += 1
      nodes.push(node)
    } else {
      nodes.push({ ...node, projectCount: matching.length })
    }
  }

  const relevantEdges = model.edges.filter(
    ({ source, target }) => projectIdsByNode.has(source) && projectIdsByNode.has(target),
  )
  if (nodes.length <= maxNodes && relevantEdges.length <= maxEdges) {
    return {
      nodes,
      edges: relevantEdges,
      aggregate: false,
      matchingProjectCount,
      omittedCategoryCount: 0,
      projectIdsByNode,
    }
  }

  const categories = nodes.filter(({ kind }) => kind === 'category')
  const groups = categories.slice(0, maxNodes)
  return {
    nodes: groups,
    edges: [],
    aggregate: true,
    matchingProjectCount,
    omittedCategoryCount: categories.length - groups.length,
    projectIdsByNode: new Map(groups.map(({ id }) => [id, projectIdsByNode.get(id) ?? []])),
  }
}

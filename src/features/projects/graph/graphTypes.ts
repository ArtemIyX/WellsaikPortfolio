import type { ProjectRelation } from '@/domain/content/schema'

export type GraphNodeId = `project:${string}` | `category:${string}` | `technology:${string}`

export interface GraphPoint {
  x: number
  y: number
}

export interface GraphNodeSize {
  width: number
  height: number
}

interface NodeBase extends GraphNodeSize {
  id: GraphNodeId
  entityId: string
  label: string
  displayLabel: string
  position: GraphPoint
}

export interface GraphProjectNode extends NodeBase {
  kind: 'project'
  summary: string
  technologyLabels: readonly string[]
}

export interface GraphContextNode extends NodeBase {
  kind: 'category' | 'technology'
  projectCount: number
}

export type GraphNode = GraphProjectNode | GraphContextNode
export type GraphEdgeKind = 'category' | 'technology' | ProjectRelation['kind']

export interface GraphEdge {
  id: string
  source: GraphNodeId
  target: GraphNodeId
  kind: GraphEdgeKind
  label?: string
}

export interface ProjectGraphModel {
  nodes: readonly GraphNode[]
  edges: readonly GraphEdge[]
  projectIdsByNode: ReadonlyMap<string, readonly string[]>
}

export interface GraphProjection extends ProjectGraphModel {
  aggregate: boolean
  matchingProjectCount: number
  omittedCategoryCount: number
}

export interface GraphLimits {
  maxNodes: number
  maxEdges: number
}

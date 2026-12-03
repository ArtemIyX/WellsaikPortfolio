import type { Edge, Node } from '@xyflow/vue'
import { catalog } from '@/domain/content/catalog'
import { buildProjectGraph } from './graphModel'
import type { GraphEdge, GraphNode, GraphProjection } from './graphTypes'

export type PortfolioFlowNode = Node<{ item: GraphNode }, 'portfolio'>
export type PortfolioFlowEdge = Edge

export const projectGraphModel = buildProjectGraph(catalog)

export function toFlowNodes(projection: GraphProjection): PortfolioFlowNode[] {
  return projection.nodes.map((item) => ({
    id: item.id,
    type: 'portfolio',
    position: item.position,
    width: item.width,
    height: item.height,
    data: { item },
  }))
}

const relationshipLabels = {
  category: 'belongs to category',
  technology: 'uses',
  'depends-on': 'depends on',
  'related-to': 'relates to',
  'part-of': 'is part of',
} satisfies Record<GraphEdge['kind'], string>

export function toFlowEdges(
  projection: GraphProjection,
  selectedNodeId: string | undefined,
  connectedProjects: ReadonlySet<string>,
): PortfolioFlowEdge[] {
  const labels = new Map(projection.nodes.map(({ id, label }) => [id, label]))

  return projection.edges.map((edge) => {
    const active = selectedNodeId === edge.source || selectedNodeId === edge.target
    const relevant = connectedProjects.has(edge.source) && connectedProjects.has(edge.target)
    return {
      id: edge.id,
      type: 'straight',
      source: edge.source,
      target: edge.target,
      sourceHandle: 'out',
      targetHandle: 'in',
      ariaLabel: [
        labels.get(edge.source),
        relationshipLabels[edge.kind],
        labels.get(edge.target),
        edge.label,
      ].filter(Boolean).join(' '),
      style: {
        stroke: active ? 'var(--color-accent)' : 'var(--color-control-border)',
        strokeWidth: active ? 2 : 1,
        vectorEffect: 'non-scaling-stroke',
        opacity: !selectedNodeId || active || relevant ? 1 : 0.4,
        ...(edge.kind === 'related-to' ? { strokeDasharray: '4 3' } : {}),
      },
    }
  })
}

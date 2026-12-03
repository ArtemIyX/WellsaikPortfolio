import { describe, expect, it } from 'vitest'
import { normalizeView } from '@/app/navigation/session'
import { fittedGraphCamera, graphDetailLevel, graphMinZoom } from '@/features/projects/graph/graphPresentation'
import type { GraphNode } from '@/features/projects/graph/graphTypes'

function project(id: string, x: number, y: number): GraphNode {
  return {
    id: `project:${id}`,
    kind: 'project',
    entityId: id,
    label: id,
    displayLabel: id,
    position: { x, y },
    width: 252,
    height: 104,
    summary: '',
    technologyLabels: [],
  }
}

describe('graph camera presentation', () => {
  it('fits a wide logical graph in a portrait canvas and round-trips the camera', () => {
    const nodes = [project('first', -2000, -320), project('last', 14000, 4800)]
    const camera = fittedGraphCamera(nodes, 280, 400)
    expect(camera).toBeDefined()
    if (!camera) throw new Error('Expected a fitted graph camera')

    expect(camera.zoom).toBeLessThan(graphMinZoom)
    for (const { position, width, height } of nodes) {
      expect(camera.x + position.x * camera.zoom).toBeGreaterThan(0)
      expect(camera.y + position.y * camera.zoom).toBeGreaterThan(0)
      expect(camera.x + (position.x + width) * camera.zoom).toBeLessThan(280)
      expect(camera.y + (position.y + height) * camera.zoom).toBeLessThan(400)
    }

    expect(normalizeView({ graphViewport: camera, graphSelectedNodeId: 'project:first' }))
      .toEqual({ graphViewport: camera, graphSelectedNodeId: 'project:first' })
    expect(normalizeView({ graphSelectedNodeId: 'unknown:first' })).toEqual({})
  })

  it('retains the current zoom detail near thresholds', () => {
    expect(graphDetailLevel(0.65, 'compact')).toBe('compact')
    expect(graphDetailLevel(0.65, 'labels')).toBe('labels')
    expect(graphDetailLevel(1.3, 'detail')).toBe('detail')
    expect(graphDetailLevel(1.3, 'labels')).toBe('labels')
  })
})
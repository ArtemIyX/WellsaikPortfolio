import type { GraphNode } from './graphTypes'

export const graphMinZoom = 0.25
export const graphMaxZoom = 2.5
const lowestFitZoom = 0.001

export interface GraphCamera {
  x: number
  y: number
  zoom: number
}

export function fittedGraphCamera(nodes: readonly GraphNode[], width: number, height: number): GraphCamera | undefined {
  if (!nodes.length || width <= 0 || height <= 0) return undefined

  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const { position, width, height } of nodes) {
    left = Math.min(left, position.x)
    top = Math.min(top, position.y)
    right = Math.max(right, position.x + width)
    bottom = Math.max(bottom, position.y + height)
  }

  const zoom = Math.max(
    lowestFitZoom,
    Math.min(graphMaxZoom, width * 0.88 / (right - left), height * 0.88 / (bottom - top)),
  )
  return {
    x: width / 2 - (left + right) * zoom / 2,
    y: height / 2 - (top + bottom) * zoom / 2,
    zoom,
  }
}

export function sameGraphCamera(left: GraphCamera, right: GraphCamera) {
  return Math.abs(left.x - right.x) < 0.1 &&
    Math.abs(left.y - right.y) < 0.1 &&
    Math.abs(left.zoom - right.zoom) < 0.0001
}

export type GraphDetailLevel = 'compact' | 'labels' | 'detail'

export function graphDetailLevel(zoom: number, current: GraphDetailLevel = 'labels'): GraphDetailLevel {
  if (zoom < (current === 'compact' ? 0.7 : 0.6)) return 'compact'
  if (zoom > (current === 'detail' ? 1.25 : 1.35)) return 'detail'
  return 'labels'
}

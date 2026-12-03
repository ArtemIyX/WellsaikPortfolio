import type { GraphNodeId, GraphNodeSize, GraphPoint } from './graphTypes'

const goldenAngle = 2.399963
const clusterBaseRadius = 210
const clusterSpread = 99
const cellSize = 256
const nodeGap = 20
const maxCollisionPasses = 12

interface LayoutNode extends GraphNodeSize {
  id: GraphNodeId
}

interface LayoutCategory {
  node?: LayoutNode
  projects: readonly LayoutNode[]
}

interface LayoutTechnology {
  node: LayoutNode
  projectIds: readonly GraphNodeId[]
}

type Rect = GraphPoint & GraphNodeSize

function byCodePoint(first: string, second: string) {
  return first === second ? 0 : first < second ? -1 : 1
}

function centered(center: GraphPoint, node: GraphNodeSize): Rect {
  return {
    x: Math.round(center.x - node.width / 2),
    y: Math.round(center.y - node.height / 2),
    width: node.width,
    height: node.height,
  }
}

function areaCells(rect: Rect, padding: number) {
  const keys: string[] = []
  const lastColumn = Math.floor((rect.x + rect.width + padding) / cellSize)
  const lastRow = Math.floor((rect.y + rect.height + padding) / cellSize)
  for (let column = Math.floor((rect.x - padding) / cellSize); column <= lastColumn; column += 1) {
    for (let row = Math.floor((rect.y - padding) / cellSize); row <= lastRow; row += 1) {
      keys.push(column + ':' + row)
    }
  }
  return keys
}

function overlaps(first: Rect, second: Rect) {
  return (
    first.x < second.x + second.width + nodeGap &&
    second.x < first.x + first.width + nodeGap &&
    first.y < second.y + second.height + nodeGap &&
    second.y < first.y + first.height + nodeGap
  )
}

function displacement(candidate: GraphPoint, preferred: GraphPoint) {
  return (candidate.x - preferred.x) ** 2 + (candidate.y - preferred.y) ** 2
}

function createPlacement() {
  const grid = new Map<string, Rect[]>()
  let rightmost = 0

  function reserve(rect: Rect): GraphPoint {
    for (const key of areaCells(rect, 0)) {
      const area = grid.get(key)
      if (area) area.push(rect)
      else grid.set(key, [rect])
    }
    rightmost = Math.max(rightmost, rect.x + rect.width)
    return { x: rect.x, y: rect.y }
  }

  return function place(center: GraphPoint, node: LayoutNode): GraphPoint {
    const preferred = centered(center, node)
    let candidate = preferred
    const visited = new Set<string>()

    for (let pass = 0; pass < maxCollisionPasses; pass += 1) {
      const nearby = new Set(areaCells(candidate, nodeGap).flatMap((key) => grid.get(key) ?? []))
      const blockers = [...nearby].filter((rect) => overlaps(candidate, rect))
      if (!blockers.length) return reserve(candidate)

      visited.add(candidate.x + ':' + candidate.y)
      const choices = [
        {
          ...candidate,
          x: Math.min(...blockers.map((rect) => rect.x)) - candidate.width - nodeGap,
        },
        { ...candidate, x: Math.max(...blockers.map((rect) => rect.x + rect.width)) + nodeGap },
        {
          ...candidate,
          y: Math.min(...blockers.map((rect) => rect.y)) - candidate.height - nodeGap,
        },
        { ...candidate, y: Math.max(...blockers.map((rect) => rect.y + rect.height)) + nodeGap },
      ].sort(
        (a, b) => displacement(a, preferred) - displacement(b, preferred) || a.y - b.y || a.x - b.x,
      )

      const next = choices.find(({ x, y }) => !visited.has(x + ':' + y))
      if (!next) break
      candidate = next
    }

    // A dense cluster gets a deterministic free position beyond the occupied bounds.
    return reserve({ ...preferred, x: rightmost + nodeGap })
  }
}

export function layoutGraph(
  categories: readonly LayoutCategory[],
  technologies: readonly LayoutTechnology[],
): ReadonlyMap<GraphNodeId, GraphPoint> {
  const place = createPlacement()
  const positions = new Map<GraphNodeId, GraphPoint>()
  const projectCenters = new Map<GraphNodeId, GraphPoint>()
  const largest = categories.reduce((max, category) => Math.max(max, category.projects.length), 0)
  // A short catalog can share a narrow map without changing positions between viewports.
  const compact =
    categories.length >= 2 && categories.length <= 3 && largest <= 4 && technologies.length <= 12
  const columns = compact ? 1 : Math.max(1, Math.ceil(Math.sqrt(categories.length)))
  const baseRadius = compact ? 146 : clusterBaseRadius
  const spread = compact ? 65 : clusterSpread
  const clusterExtent = baseRadius + spread * Math.sqrt(largest)
  const spacing = compact ? Math.round(clusterExtent + 115) : 2 * clusterExtent + 280
  const technologyOffset = compact ? 108 : 135
  const categoryCenters = categories.map((_, index) => ({
    x: (index % columns) * spacing,
    y: Math.floor(index / columns) * spacing,
  }))

  // Category anchors stay fixed. All later placements respect them.
  categories.forEach(({ node }, index) => {
    const center = categoryCenters[index]
    if (node && center) positions.set(node.id, place(center, node))
  })

  categories.forEach(({ projects }, categoryIndex) => {
    const center = categoryCenters[categoryIndex]
    if (!center) return
    const ordered = [...projects].sort((a, b) => byCodePoint(a.id, b.id))
    ordered.forEach((project, index) => {
      const angle = index * goldenAngle
      const radius = baseRadius + spread * Math.sqrt(index)
      const position = place(
        {
          x: center.x + Math.cos(angle) * radius,
          y: center.y + Math.sin(angle) * radius,
        },
        project,
      )

      positions.set(project.id, position)
      projectCenters.set(project.id, {
        x: position.x + project.width / 2,
        y: position.y + project.height / 2,
      })
    })
  })

  technologies.forEach(({ node, projectIds }, index) => {
    let count = 0
    let x = 0
    let y = 0
    for (const id of projectIds) {
      const center = projectCenters.get(id)
      if (center) {
        count += 1
        x += center.x
        y += center.y
      }
    }

    if (!count) return
    const angle = index * goldenAngle
    positions.set(
      node.id,
      place(
        {
          x: x / count + technologyOffset * Math.cos(angle),
          y: y / count + technologyOffset * Math.sin(angle),
        },
        node,
      ),
    )
  })

  return positions
}

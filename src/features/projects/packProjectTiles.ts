import type { ProjectSummary } from '@/domain/content/catalog-types'

type Orientation = ProjectSummary['gridOrientation']

interface Dimensions {
  width: number
  height: number
}

interface Rectangle extends Dimensions {
  x: number
  y: number
}

const aspectRatios = { landscape: 1.55, portrait: 2 / 3 }

export function projectTileDimensions(weight: number, orientation: Orientation): Dimensions {
  const ratio = orientation ? aspectRatios[orientation] : 1
  const side = Math.sqrt(weight)
  const aspect = Math.sqrt(ratio)
  return { width: side * aspect, height: side / aspect }
}

function rowQuality(total: number, smallest: number, largest: number, side: number) {
  const ratio = (total / side) ** 2
  return Math.max(largest / ratio, ratio / smallest)
}

function matchesTileOrientation(width: number, height: number, orientation: Orientation) {
  return orientation === undefined || (orientation === 'portrait' ? height > width : width > height)
}

// Pack largest-first weights into strips while keeping tile proportions readable.
function packStrips(
  weights: readonly number[],
  width: number,
  height: number,
  orientations: readonly Orientation[] = [],
): Rectangle[] {
  const largestWeight = weights.reduce((max, weight) => Math.max(max, weight), 0)
  const normalized = weights.map((weight) => weight / largestWeight)
  const total = normalized.reduce((sum, weight) => sum + weight, 0)
  const areas = normalized.map((weight) => (weight / total) * width * height)
  const bounds = { x: 0, y: 0, width, height }
  const rectangles: Rectangle[] = []
  let start = 0

  while (start < areas.length) {
    const preferredAxis = bounds.width >= bounds.height
    const firstArea = areas[start]!

    function chooseStrip(vertical: boolean) {
      const side = vertical ? bounds.height : bounds.width
      let minThickness = 0
      let maxThickness = Infinity
      let sum = 0
      let largest = 0
      let smallest = Infinity
      let best: { vertical: boolean; side: number; sum: number; end: number; quality: number } | undefined

      for (let index = start; index < areas.length; index++) {
        const area = areas[index]!
        sum += area
        largest = Math.max(largest, area)
        smallest = Math.min(smallest, area)
        const orientation = orientations[index]
        if (orientation) {
          const sideOfSquare = Math.sqrt(area)
          if (vertical === (orientation === 'landscape')) {
            minThickness = Math.max(minThickness, sideOfSquare)
          } else {
            maxThickness = Math.min(maxThickness, sideOfSquare)
          }
        }
        const thickness = sum / side
        if (thickness >= maxThickness) break
        if (thickness <= minThickness) continue
        const quality = rowQuality(sum, smallest, largest, side)
        if (!best || quality < best.quality) best = { vertical, side, sum, end: index + 1, quality }
      }
      return best
    }

    const preferred = chooseStrip(preferredAxis)
    const alternative = chooseStrip(!preferredAxis)
    const strip = alternative && (!preferred || alternative.quality < preferred.quality)
      ? alternative
      : preferred
    const { vertical, side, sum, end } = strip ?? {
      vertical: preferredAxis,
      side: preferredAxis ? bounds.height : bounds.width,
      sum: firstArea,
      end: start + 1,
    }
    const thickness = sum / side
    let offset = 0
    for (const area of areas.slice(start, end)) {
      const length = area / thickness
      rectangles.push(vertical
        ? { x: bounds.x, y: bounds.y + offset, width: thickness, height: length }
        : { x: bounds.x + offset, y: bounds.y, width: length, height: thickness })
      offset += length
    }

    if (vertical) {
      bounds.x += thickness
      bounds.width -= thickness
    } else {
      bounds.y += thickness
      bounds.height -= thickness
    }
    start = end
  }

  return rectangles
}


function packingOrders(tiles: readonly { weight: number; orientation: Orientation; index: number }[]) {
  const portrait = tiles.find((tile) => tile.orientation === 'portrait')
  if (!portrait) return [tiles]

  const featured = tiles.filter((tile) => tile.weight >= portrait.weight)
  const others = tiles.filter((tile) => tile.weight < portrait.weight)
  const wide = others.filter((tile) => tile.orientation === 'landscape')
  if (!wide.length) return [tiles]

  const wideWeight = Math.max(...wide.map(({ weight }) => weight))
  const squares = others.filter((tile) => !tile.orientation && tile.weight >= wideWeight)
  const rest = others.filter((tile) => !wide.includes(tile) && !squares.includes(tile))
  return [
    tiles,
    [...featured, ...squares, ...wide, ...rest],
    [...featured.filter((tile) => tile !== portrait), ...wide, portrait, ...squares, ...rest],
  ]
}

export function packProjectTiles(dimensions: readonly Dimensions[], width: number, preferredUnit: number) {
  if (!dimensions.length || width <= 0) return undefined

  const tiles = dimensions.map((size, index) => {
    const ratio = size.width / size.height
    const orientation: Orientation = ratio > 1 ? 'landscape' : ratio < 1 ? 'portrait' : undefined
    return { weight: size.width * size.height, orientation, index }
  })
  const total = tiles.reduce((sum, tile) => sum + tile.weight, 0)
  const maxWidth = Math.max(...dimensions.map((tile) => tile.width))
  const unit = Math.min(preferredUnit, width / maxWidth)
  const preferredHeight = total * unit * unit / width
  const legibleSide = Math.min(preferredUnit * 0.52, width / 4.1)
  let best: { height: number; rects: Rectangle[]; cost: number } | undefined

  // Try nearby board proportions so a fixed height does not force bad tile shapes.
  for (const order of packingOrders(tiles)) {
    const weights = order.map(({ weight }) => weight)
    const orientations = order.map(({ orientation }) => orientation)
    for (let step = -24; step <= 28; step++) {
      const height = preferredHeight * 1.04 ** step
      const packed = packStrips(weights, width, height, orientations)
      let cost = Math.abs(step) * 0.009
      for (const [index, rect] of packed.entries()) {
        const orientation = orientations[index]
        const target = orientation ? aspectRatios[orientation] : 1
        const ratio = rect.width / rect.height
        cost += Math.log(ratio / target) ** 2 / packed.length
        if (!matchesTileOrientation(rect.width, rect.height, orientation)) cost += 100
        const shortSide = Math.min(rect.width, rect.height)
        if (shortSide < legibleSide) cost += (1 - shortSide / legibleSide) * 0.32
      }
      if (!best || cost < best.cost) {
        const rects: Rectangle[] = []
        order.forEach((tile, index) => { rects[tile.index] = packed[index]! })
        best = { height, rects, cost }
      }
    }
  }

  return best
}

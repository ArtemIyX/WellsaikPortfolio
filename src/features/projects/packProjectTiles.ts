import type { ProjectSummary } from '@/domain/content/catalog-types'

type Orientation = ProjectSummary['gridOrientation']

interface Rectangle {
  x: number
  y: number
  width: number
  height: number
}

function rowQuality(total: number, smallest: number, largest: number, side: number) {
  const ratio = (total / side) ** 2
  return Math.max(largest / ratio, ratio / smallest)
}

export function matchesTileOrientation(width: number, height: number, orientation: Orientation) {
  return orientation === undefined || (orientation === 'portrait' ? height > width : width > height)
}

// Pack largest-first weights into strips while keeping tile proportions readable.
export function packProjectTiles(
  weights: readonly number[],
  width: number,
  height: number,
  orientations: readonly Orientation[] = [],
): Rectangle[] {
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  const areas = weights.map((weight) => weight * width * height / total)
  const bounds = { x: 0, y: 0, width, height }
  const rectangles: Rectangle[] = []
  let start = 0

  while (start < areas.length) {
    const vertical = bounds.width >= bounds.height
    const side = vertical ? bounds.height : bounds.width
    const largest = areas[start]!
    function grade(totalArea: number, end: number) {
      const thickness = totalArea / side
      const fits = areas.slice(start, end).every((area, index) => {
        const length = area / thickness
        return matchesTileOrientation(
          vertical ? thickness : length,
          vertical ? length : thickness,
          orientations[start + index],
        )
      })
      return fits ? rowQuality(totalArea, areas[end - 1]!, largest, side) : Infinity
    }

    let sum = largest
    let end = start + 1
    let quality = grade(sum, end)
    while (end < areas.length) {
      const nextSum = sum + areas[end]!
      const nextQuality = grade(nextSum, end + 1)
      if (nextQuality > quality) break
      sum = nextSum
      end += 1
      quality = nextQuality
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

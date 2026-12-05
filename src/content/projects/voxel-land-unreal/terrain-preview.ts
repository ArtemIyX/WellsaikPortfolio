type Point = [number, number]

const colors = [
  [119, 204, 204],
  [87, 162, 210],
  [96, 120, 176],
  [65, 87, 117],
] as const
const outlines = ['#96e4d7', '#72afe2', '#8394ce', 'transparent'] as const

function canvasSetup(canvas: HTMLCanvasElement) {
  const box = canvas.getBoundingClientRect()
  const scale = Math.min(2, devicePixelRatio || 1)
  const w = Math.round(box.width * scale),
    h = Math.round(box.height * scale)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  const ctx = canvas.getContext('2d')
  if (!ctx || !w || !h) return
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, box.width, box.height)
  return [ctx, box.width, box.height] as const
}
function path(
  ctx: CanvasRenderingContext2D,
  points: readonly [Point, ...Point[]],
  fill: string | CanvasGradient | null,
  stroke: string | null,
  width = 1,
) {
  ctx.beginPath()
  ctx.moveTo(...points[0])
  for (const point of points.slice(1)) ctx.lineTo(...point)
  ctx.closePath()
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke()
  }
}
function hill(x: number, y: number) {
  return (
    Math.sin(x * 0.71 + y * 0.19) * 0.33 +
    Math.cos(y * 0.68 - x * 0.23) * 0.3 +
    Math.sin(x * 0.4 - y * 0.57) * 0.37 +
    Math.sin(x * 1.72 + y * 1.86) * 0.07
  )
}
export function drawWorld(canvas: HTMLCanvasElement, walked: number, lines: boolean) {
  const frame = canvasSetup(canvas)
  if (!frame) return
  const [ctx, w, h] = frame
  const sx = Math.min(w / 24, h / 8.4),
    sy = sx * 0.32,
    flat = h * 0.54
  const height = (x: number, y: number) => hill(x + walked, y + walked * 0.45)
  const point = (x: number, y: number): Point => [
    w / 2 + (x - y) * sx,
    flat + (x + y) * sy - height(x, y) * sx * 1.08,
  ]
  for (let i = 0; i < 170; i++) {
    const x = (i * 173.37) % w,
      y = (i * 79.17) % h
    ctx.fillStyle = i % 6 === 0 ? '#abcee451' : '#abcee41c'
    ctx.fillRect(x, y, i % 6 === 0 ? 1.3 : 0.7, i % 6 === 0 ? 1.3 : 0.7)
  }
  const shift = walked % 1
  const chunks: [number, number, number][] = []
  for (let x = -7; x <= 7; x++)
    for (let y = -7; y <= 7; y++) {
      const ax = x - shift - 0.5,
        ay = y - 0.5
      const distance = Math.hypot(ax + 0.5, ay + 0.5)
      if (distance <= 7.5) chunks.push([ax, ay, distance])
    }
  chunks.sort((a, b) => a[0] + a[1] - b[0] - b[1])
  for (const [x, y, d] of chunks) {
    const lod = d < 1.6 ? 0 : d < 3.12 ? 1 : d < 4.65 ? 2 : 3
    const n = ([6, 3, 2, 1] as const)[lod]
    const vertices = [point(x, y), point(x + 1, y), point(x + 1, y + 1), point(x, y + 1)] as const
    const lerp = (a: Point, b: Point, t: number): Point => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
    ]
    // Interpolate shared borders so neighboring LODs meet without gaps.
    const vertex = (a: number, b: number) => {
      if (a === 0) return lerp(vertices[0], vertices[3], b / n)
      if (a === n) return lerp(vertices[1], vertices[2], b / n)
      if (b === 0) return lerp(vertices[0], vertices[1], a / n)
      if (b === n) return lerp(vertices[3], vertices[2], a / n)
      return point(x + a / n, y + b / n)
    }
    if (d > 6.25) {
      for (const [a, b] of [
        [vertices[1], vertices[2]],
        [vertices[2], vertices[3]],
      ] as const) {
        if (x + y < 1) continue
        path(ctx, [a, b, [b[0], b[1] + sy * 0.66], [a[0], a[1] + sy * 0.66]], '#0c2133', null)
      }
    }
    for (let depth = 0; depth < 2 * n - 1; depth++)
      for (let a = 0; a < n; a++) {
        const b = depth - a
        if (b < 0 || b >= n) continue
        const xx = x + a / n,
          yy = y + b / n
        const p = [vertex(a, b), vertex(a + 1, b), vertex(a + 1, b + 1), vertex(a, b + 1)] as const
        const slope = (height(xx + 1 / n, yy) - height(xx, yy)) * n
        const lift = 0.12 * height(xx, yy) + slope * 0.33 + (lod === 0 ? 0.12 : 0)
        const tint = (offset: number) =>
          'rgb(' +
          colors[lod].map((v) => Math.max(0, Math.round(v * (0.68 + lift + offset)))).join(' ') +
          ')'
        path(ctx, [p[0], p[1], p[2]], tint(0), tint(0), 0.9)
        path(ctx, [p[0], p[2], p[3]], tint(-0.076), tint(-0.076), 0.9)
        if (lines && lod < 3) {
          ctx.strokeStyle = lod === 0 ? '#b9fff332' : '#b9daff27'
          ctx.lineWidth = 0.55
          ctx.beginPath()
          ctx.moveTo(...p[1])
          ctx.lineTo(...p[2])
          ctx.lineTo(...p[3])
          ctx.stroke()
          const edge = (start: 0 | 1 | 2 | 3, end: 0 | 1 | 2 | 3) => {
            ctx.beginPath()
            ctx.moveTo(...p[start])
            ctx.lineTo(...p[end])
            ctx.stroke()
          }
          ctx.strokeStyle = outlines[lod]
          ctx.globalAlpha = 0.72
          ctx.lineWidth = 1
          if (a === n - 1) edge(1, 2)
          if (b === n - 1) edge(2, 3)
          if (a === 0) edge(0, 3)
          if (b === 0) edge(0, 1)
          ctx.globalAlpha = 1
        }
      }
  }
  const [px, py] = point(0, 0)
  const glow = ctx.createRadialGradient(px, py, 0, px, py, 34)
  glow.addColorStop(0, '#92fff489')
  glow.addColorStop(1, '#92fff400')
  ctx.fillStyle = glow
  ctx.fillRect(px - 34, py - 34, 68, 68)
  ctx.strokeStyle = '#bcfff0'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.ellipse(px, py, 13, 6, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(px, py)
  ctx.lineTo(px, py - 31)
  ctx.stroke()
  ctx.fillStyle = '#edfff9'
  ctx.beginPath()
  ctx.arc(px, py - 31, 4, 0, 7)
  ctx.fill()
  ctx.font = '600 13px Segoe UI, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#0c2434'
  ctx.beginPath()
  ctx.roundRect(px - 29, py - 65, 58, 22, 6)
  ctx.fill()
  ctx.fillStyle = '#efffff'
  ctx.fillText('Player', px, py - 50)
}
export function drawGeneration(canvas: HTMLCanvasElement, stage: number, reveal: number) {
  const frame = canvasSetup(canvas)
  if (!frame) return
  const [ctx, w, h] = frame
  const sx = Math.min(w / 30, h / 15),
    sy = sx * 0.38
  const point = (x: number, y: number, z: number): Point => [
    w / 2 + (x - y) * sx,
    h * 0.61 + (x + y - 11) * sy - z * sx * 0.81,
  ]
  const elevation = (x: number, y: number) => 2.2 + hill(x * 0.53, y * 0.4) * 2
  ctx.globalAlpha = 0.6
  path(
    ctx,
    [point(0, 0, 0), point(11, 0, 0), point(11, 11, 0), point(0, 11, 0)],
    '#102638',
    '#466781',
  )
  ctx.globalAlpha = 1
  for (let depth = 0; depth < 21; depth++)
    for (let x = 0; x < 11; x++) {
      const y = depth - x
      if (y < 0 || y >= 11) continue
      ctx.globalAlpha = Math.max(0.07, Math.min(1, reveal * 22 - depth + 1))
      if (stage === 1) {
        const z = Math.max(1, Math.round(elevation(x + 0.5, y + 0.5)))
        const a = point(x, y, z),
          b = point(x + 1, y, z),
          c = point(x + 1, y + 1, z),
          d = point(x, y + 1, z)
        path(ctx, [b, c, point(x + 1, y + 1, 0), point(x + 1, y, 0)], '#214f64', '#477e90', 0.7)
        path(ctx, [c, d, point(x, y + 1, 0), point(x + 1, y + 1, 0)], '#163b54', '#3e6e88', 0.7)
        for (let j = 1; j < z; j++) {
          ctx.strokeStyle = '#78a8c44d'
          ctx.beginPath()
          ctx.moveTo(...point(x + 1, y, j))
          ctx.lineTo(...point(x + 1, y + 1, j))
          ctx.lineTo(...point(x, y + 1, j))
          ctx.stroke()
        }
        path(ctx, [a, b, c, d], z > 3 ? '#7cc5c6' : '#4b93af', '#aadce1', 0.65)
        continue
      }
      const surfacePoint = (xx: number, yy: number) => point(xx, yy, elevation(xx, yy))
      const p = [
        surfacePoint(x, y),
        surfacePoint(x + 1, y),
        surfacePoint(x + 1, y + 1),
        surfacePoint(x, y + 1),
      ] as const
      if (stage === 0) {
        path(ctx, p, '#28587650', '#68afdc', 0.75)
      } else {
        const k = elevation(x, y)
        const color = 'hsl(' + Math.round(198 - k * 5) + ' 42% ' + Math.round(27 + k * 8) + '%)'
        path(ctx, [p[0], p[1], p[2]], color, '#b3ecf169', 0.65)
        path(ctx, [p[0], p[2], p[3]], color, '#b3ecf151', 0.65)
      }
    }
  ctx.globalAlpha = 1
}
export function drawTrace(canvas: HTMLCanvasElement) {
  const frame = canvasSetup(canvas)
  if (!frame) return
  const [ctx, w, h] = frame
  const left = 46,
    right = w - 12,
    top = 17,
    bottom = h - 23
  const y = (ms: number) => bottom - ((bottom - top) * ms) / 9
  ctx.font = '11px Segoe UI, sans-serif'
  ctx.textBaseline = 'middle'
  for (const value of [0, 4, 8.33]) {
    ctx.fillStyle = '#abc3db'
    ctx.fillText(value === 8.33 ? '8.33 ms' : value + ' ms', 0, y(value))
    ctx.strokeStyle = value === 8.33 ? '#84a4c5' : '#263d55'
    ctx.setLineDash(value === 8.33 ? [4, 4] : [])
    ctx.beginPath()
    ctx.moveTo(left, y(value))
    ctx.lineTo(right, y(value))
    ctx.stroke()
  }
  ctx.setLineDash([])
  // A synthetic series for the frame-budget illustration.
  const data = Array.from({ length: 72 }, (_, i): Point => [
    left + ((right - left) * i) / 71,
    y(2.75 + 0.27 * Math.sin(i * 0.47) + 0.18 * Math.cos(i * 1.43) + 0.19 * Math.sin(i * 2.7)),
  ])
  const gradient = ctx.createLinearGradient(0, top, 0, bottom)
  gradient.addColorStop(0, '#76caff72')
  gradient.addColorStop(1, '#4381af04')
  path(ctx, [[left, bottom], ...data, [right, bottom]], gradient, null)
  ctx.strokeStyle = '#8fd5ff'
  ctx.lineWidth = 1.65
  ctx.beginPath()
  for (const [x, y] of data) ctx.lineTo(x, y)
  ctx.stroke()
  ctx.fillStyle = '#abc3db'
  ctx.fillText('Frame 1', left, bottom + 15)
  ctx.textAlign = 'right'
  ctx.fillText('Frame 72', right, bottom + 15)
  ctx.textAlign = 'left'
}

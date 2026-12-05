import { describe, expect, it } from 'vitest'
import {
  barAngle,
  barHalfLength,
  sampleDiskRadius,
  sampleSpiralArm,
} from '../../src/background/renderer/milky-way'
import {
  galaxySeed,
  generateParticles,
  particleStride,
} from '../../src/background/renderer/particles'
import { writeViewProjection } from '../../src/background/renderer/projection'
import {
  createQualityState,
  framebufferSize,
  galaxyBudgets,
  sampleQuality,
} from '../../src/background/renderer/quality'

describe('Milky Way model', () => {
  function randomSequence(...values: number[]) {
    let index = 0
    return () => values[index++] ?? 0
  }

  it('uses the measured bar half-length and exponential disk scale', () => {
    expect(barHalfLength * 16).toBe(5)
    expect(sampleDiskRadius(randomSequence(0.25, 0.5)) * 16).toBeCloseTo(
      -2.15 * Math.log(0.75 * 0.5),
      10,
    )
  })

  it('uses the published Scutum–Centaurus kink, pitch angles and perpendicular width', () => {
    const degrees = Math.PI / 180
    const armAt = (azimuth: number, normalSample = 0) =>
      sampleSpiralArm(randomSequence(0, (azimuth + 274) / 378, normalSample, 0))
    const outer = armAt(0)
    const kink = armAt(23)
    const inner = armAt(60)
    expect(outer.radius * 16).toBeCloseTo(
      4.91 * Math.exp(23 * degrees * Math.tan(14.1 * degrees)),
      10,
    )
    expect(kink.radius * 16).toBeCloseTo(4.91, 10)
    expect(inner.radius * 16).toBeCloseTo(
      4.91 * Math.exp(-37 * degrees * Math.tan(12.1 * degrees)),
      10,
    )

    const displaced = armAt(23, 1 - Math.exp(-0.5))
    const x = displaced.radius * Math.cos(displaced.angle) - kink.radius * Math.cos(kink.angle)
    const y = displaced.radius * Math.sin(displaced.angle) - kink.radius * Math.sin(kink.angle)
    expect(Math.hypot(x, y) * 16).toBeCloseTo(0.23, 10)
  })
})

describe('galaxy particles', () => {
  it('uses the seed and keeps the lower tiers as exact prefixes of the full buffer', () => {
    const low = generateParticles(galaxySeed, galaxyBudgets.low.particles)
    const high = generateParticles(galaxySeed)
    expect(high.length).toBe(galaxyBudgets.high.particles * particleStride)
    expect(high.slice(0, low.length)).toEqual(low)
    expect(generateParticles(galaxySeed + 1, 1)).not.toEqual(low.slice(0, particleStride))
    expect(high.every(Number.isFinite)).toBe(true)
  })

  it('keeps the stellar bar, filled disk and sparse field in every quality tier', () => {
    const particles = generateParticles(galaxySeed)
    for (const { particles: count } of Object.values(galaxyBudgets)) {
      let field = 0
      let alongBar = 0
      let acrossBar = 0
      const diskQuadrants = [0, 0, 0, 0]
      for (let index = 0; index < count; index += 1) {
        const offset = index * particleStride
        const a = particles[offset] ?? 0
        const b = particles[offset + 1] ?? 0
        const orientation = particles[offset + 2] ?? 0
        const phase = particles[offset + 3] ?? 0
        const speed = particles[offset + 4] ?? 0
        if (speed < 0.0001) {
          field += 1
          continue
        }

        // Reconstruct the time-zero point using the same orbit as the vertex shader.
        const orbitX = a * Math.cos(phase)
        const orbitY = b * Math.sin(phase)
        const x = orbitX * Math.cos(orientation) - orbitY * Math.sin(orientation)
        const y = orbitX * Math.sin(orientation) + orbitY * Math.cos(orientation)
        const radius = Math.hypot(x, y)
        if (radius < 0.29) {
          const angleFromBar = Math.atan2(y, x) - barAngle
          const light = particles[offset + 7] ?? 0
          alongBar += light * (radius * Math.cos(angleFromBar)) ** 2
          acrossBar += light * (radius * Math.sin(angleFromBar)) ** 2
        }
        if (radius > 0.45 && radius < 0.85) {
          const quadrant = (x > 0 ? 1 : 0) + (y > 0 ? 2 : 0)
          diskQuadrants[quadrant] = (diskQuadrants[quadrant] ?? 0) + 1
        }
      }
      expect(field / count).toBeCloseTo(0.2)
      expect(alongBar).toBeGreaterThan(1.65 * acrossBar)
      expect(Math.min(...diskQuadrants)).toBeGreaterThan(count * 0.015)
    }
  })
})

describe('galaxy projection and framebuffer', () => {
  it('fits the same oblique disk on portrait and desktop CSS viewports', () => {
    const projection = new Float32Array(16)
    for (const [width, height, centerX, centerY] of [
      [390, 844, 0.12, 0.64],
      [720, 800, 0.12, 0.282],
      [1024, 768, 0.325, 0.1033],
      [1920, 1080, 0.34, 0.12],
      [2520, 1080, 0.34, 0.12],
      [5120, 1440, 0.34, 0.12],
    ] as const) {
      writeViewProjection(projection, width, height)
      const horizontal = Math.hypot((projection[0] ?? 0) * width, (projection[1] ?? 0) * height)
      const vertical = Math.hypot((projection[4] ?? 0) * width, (projection[5] ?? 0) * height)
      expect(vertical / horizontal).toBeCloseTo(0.72)
      expect(horizontal).toBeCloseTo(Math.min(height * 1.17, width * 0.91), 3)
      expect(projection[12]).toBeCloseTo(centerX, 3)
      expect(projection[13]).toBeCloseTo(centerY, 3)
    }
  })

  it('keeps the bake centered without changing scale or tilt', () => {
    const live = new Float32Array(16)
    const centered = new Float32Array(16)
    writeViewProjection(live, 1800, 1250)
    writeViewProjection(centered, 1800, 1250, 0, 'centered')

    expect(centered.slice(0, 12)).toEqual(live.slice(0, 12))
    expect(centered.slice(12, 14)).toEqual(new Float32Array(2))
    expect(centered[15]).toBe(1)
  })

  it('keeps ultrawide buffer pixels within every tier and respects display aspect', () => {
    const size = { cssWidth: 5120, cssHeight: 1440, devicePixelRatio: 3 }
    for (const tier of ['low', 'medium', 'high'] as const) {
      const result = framebufferSize(size, tier, { width: 8192, height: 8192 })
      if (!result) throw new Error('Expected a positive framebuffer size')
      expect(result.width * result.height).toBeLessThanOrEqual(galaxyBudgets[tier].maxPixels)
      const aspect = size.cssWidth / size.cssHeight
      expect(Math.abs(result.width - result.height * aspect)).toBeLessThan(aspect + 1)
      expect(result.pointScale).toBeLessThan(1)
    }
  })

  it('applies device and driver caps and skips empty or invalid sizes', () => {
    const size = { cssWidth: 800, cssHeight: 400, devicePixelRatio: 2 }
    expect(framebufferSize(size, 'high', { width: 300, height: 8192 })).toEqual({
      width: 300,
      height: 150,
      pointScale: 0.375,
    })
    expect(
      framebufferSize(
        size,
        'high',
        { width: 8192, height: 8192 },
        { maxDpr: 0.75, maxPixels: 450_000 },
      ),
    ).toEqual({
      width: 600,
      height: 300,
      pointScale: 0.75,
    })
    expect(
      framebufferSize({ ...size, cssWidth: 0 }, 'high', { width: 8192, height: 8192 }),
    ).toBeUndefined()
    expect(
      framebufferSize({ ...size, devicePixelRatio: Number.NaN }, 'low', { width: 1, height: 1 }),
    ).toBeUndefined()
  })
})

describe('adaptive galaxy quality', () => {
  function runWindow(
    state: ReturnType<typeof createQualityState>,
    start: number,
    end: number,
    sample: { missed: boolean; frameMs: number; budgetMs: number },
  ) {
    for (let now = start; now <= end; now += 100) {
      state = sampleQuality(state, { ...sample, now })
    }
    return state
  }

  it('downgrades on missed deadlines against the active cap and holds the cooldown', () => {
    const slow = { missed: true, frameMs: 7, budgetMs: 1000 / 30 }
    const original = createQualityState('high', 0)
    const medium = runWindow(original, 100, 3000, slow)
    expect(medium.tier).toBe('medium')
    const cooling = runWindow(medium, 3100, 7900, slow)
    expect(cooling.tier).toBe('medium')
    expect(runWindow(cooling, 8000, 9100, slow).tier).toBe('low')
  })

  it('downgrades a high CPU submission fraction and upgrades only after sustained headroom', () => {
    const fast = { missed: false, frameMs: 5, budgetMs: 50 }
    const busy = { missed: false, frameMs: 25, budgetMs: 1000 / 30 }
    expect(runWindow(createQualityState('high', 0), 0, 3000, busy).tier).toBe('medium')
    const low = runWindow(createQualityState('low', 0), 0, 9900, fast)
    expect(low.tier).toBe('low')
    expect(runWindow(low, 10000, 10000, fast).tier).toBe('medium')
  })

  it('does not count a suspended frame gap toward an upgrade', () => {
    const fast = { missed: false, frameMs: 5, budgetMs: 50 }
    const low = runWindow(createQualityState('low', 0), 0, 5000, fast)
    expect(runWindow(low, 15000, 19900, fast).tier).toBe('low')
  })
})

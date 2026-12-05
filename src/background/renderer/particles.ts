import { barAngle, barHalfLength, sampleDiskRadius, sampleSpiralArm } from './milky-way'

export const galaxySeed = 0x126e4b83
export const particleStride = 11
export const maximumParticles = 90_000

const fullTurn = Math.PI * 2
const populations = [
  'arm',
  'disk',
  'bar',
  'disk',
  'field',
  'arm',
  'bulge',
  'disk',
  'arm',
  'field',
  'arm',
  'disk',
  'bar',
  'disk',
  'field',
  'arm',
  'bulge',
  'disk',
  'arm',
  'field',
] as const

function makeRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let bits = Math.imul(state ^ (state >>> 15), state | 1)
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61)
    return ((bits ^ (bits >>> 14)) >>> 0) / 0x100000000
  }
}

type Population = (typeof populations)[number]
type Random = () => number

function samplePosition(population: Population, random: Random) {
  switch (population) {
    case 'bar': {
      const distance = random() ** 0.64
      const phase = fullTurn * random()
      const along = barHalfLength * distance * Math.cos(phase)
      const across = 0.083 * distance * Math.sin(phase)
      return {
        radius: Math.hypot(along, across),
        angle: barAngle + Math.atan2(across, along),
        structure: 1 - 0.53 * distance ** 2,
      }
    }
    case 'bulge': {
      const distance = random() ** 0.72
      return { radius: 0.19 * distance, angle: fullTurn * random(), structure: 1 - 0.64 * distance }
    }
    case 'arm':
      return sampleSpiralArm(random)
    case 'disk': {
      const radius = sampleDiskRadius(random)
      const angle = fullTurn * random()
      const clouds =
        0.79 + 0.21 * Math.cos(3 * angle - 16 * radius) * Math.sin(26 * radius + 4 * angle)
      const centralExposure = 0.23 + 0.77 * Math.min(1, radius / barHalfLength)
      return { radius, angle, structure: centralExposure * clouds }
    }
    case 'field':
      return { radius: 2.85 * Math.sqrt(random()), angle: fullTurn * random(), structure: 1 }
  }
}

function stellarIntensity(population: Population, luminous: number) {
  switch (population) {
    case 'bar':
      return 0.23 + 0.24 * luminous
    case 'bulge':
      return 0.16 + 0.19 * luminous
    case 'arm':
      return 0.21 + 0.37 * luminous
    case 'disk':
      return 0.185 + 0.23 * luminous
    case 'field':
      return 0.033 + 0.34 * luminous ** 3
  }
}

/** Interleave the stellar populations so every draw tier shows the same structure. */
export function generateParticles(seed: number, count = maximumParticles) {
  if (!Number.isInteger(count) || count < 0 || count > maximumParticles) {
    throw new RangeError('Galaxy particle count is outside the renderer budget.')
  }

  const buffer = new Float32Array(count * particleStride)
  const random = makeRandom(seed)

  for (let index = 0; index < count; index += 1) {
    const population = populations[index % populations.length] ?? 'field'
    const field = population === 'field'
    const center = population === 'bar' || population === 'bulge'
    const { angle, radius, structure } = samplePosition(population, random)

    // Choose the orbital phase that places each particle on its sampled position at time zero.
    const orientation = center ? barAngle : radius * 2.4 - 0.6
    const axisRatio = field ? 0.96 : center ? 0.86 : 0.72 + 0.19 * random()
    const phase = Math.atan2(
      Math.sin(angle - orientation) / axisRatio,
      Math.cos(angle - orientation),
    )
    const major =
      radius * Math.hypot(Math.cos(angle - orientation), Math.sin(angle - orientation) / axisRatio)
    const luminous = random() ** 2.1
    const size = field ? 0.86 + 1.38 * random() ** 5 : 1.55 + (center ? 0.78 : 1.52) * luminous
    const temperature = random()
    const warm = temperature < (center ? 0.72 : population === 'disk' ? 0.38 : 0.2)
    const cool = !warm && temperature > (center ? 0.96 : 0.6)
    const intensity = stellarIntensity(population, luminous) * structure

    const offset = index * particleStride
    buffer[offset] = major
    buffer[offset + 1] = major * axisRatio
    buffer[offset + 2] = orientation
    buffer[offset + 3] = phase
    buffer[offset + 4] = field ? 0.00006 : center ? 0.00018 : 0.00074 / (radius + 0.48)
    buffer[offset + 5] = size
    const thickness = field ? 0.34 : population === 'bulge' ? 0.085 : 0.027 + 0.018 * radius
    buffer[offset + 6] = (random() + random() - 1) * thickness
    buffer[offset + 7] = intensity
    buffer[offset + 8] = warm ? 0.77 : cool ? 0.44 : 0.64
    buffer[offset + 9] = warm ? 0.61 : cool ? 0.64 : 0.69
    buffer[offset + 10] = warm ? 0.38 : cool ? 0.86 : 0.73
  }

  return buffer
}

export const galaxySeed = 0x126e4b83
export const particleStride = 11
export const maximumParticles = 90_000

const fullTurn = Math.PI * 2
const populations = [
  'arm',
  'arm',
  'core',
  'arm',
  'field',
  'arm',
  'arm',
  'core',
  'arm',
  'field',
  'arm',
  'arm',
  'arm',
  'core',
  'arm',
  'field',
  'arm',
  'arm',
  'core',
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

/** Each tier draws a prefix of this interleaved buffer. The strata keep the core and field visible. */
export function generateParticles(seed: number, count = maximumParticles) {
  if (!Number.isInteger(count) || count < 0 || count > maximumParticles) {
    throw new RangeError('Galaxy particle count is outside the renderer budget.')
  }

  const buffer = new Float32Array(count * particleStride)
  const random = makeRandom(seed)

  for (let index = 0; index < count; index += 1) {
    const field = populations[index % populations.length] === 'field'
    const core = populations[index % populations.length] === 'core'
    const arm = random() >= 0.57 ? 1 : 0
    const radius = core
      ? 0.002 + 0.245 * random() ** 2
      : field
        ? 0.3 + 2.55 * Math.sqrt(random())
        : 0.043 + 1.06 * random() ** 1.12
    const spread = random() + random() + random() - 1.5
    const spine = (1.7 - 0.06 * arm) * Math.log(radius + 0.11) + arm * (Math.PI - 0.12)
    const angle =
      core || field ? fullTurn * random() : spine + spread * (0.29 + 0.67 * radius + 0.11 * arm)

    // Choose the orbital phase that places each particle on its authored spiral at time zero.
    const orientation = radius * 2.4 - 0.6
    const eccentricity = field ? 0.96 : core ? 0.85 : 0.61 + 0.18 * random()
    const phase = Math.atan2(
      Math.sin(angle - orientation) / eccentricity,
      Math.cos(angle - orientation),
    )
    const major =
      radius *
      Math.hypot(Math.cos(angle - orientation), Math.sin(angle - orientation) / eccentricity)
    const luminous = random() ** 2.1
    const size = field ? 0.86 + 1.38 * random() ** 5 : 1.15 + (core ? 0.95 : 1.9) * luminous
    const temperature = random()
    const warm = temperature < (core ? 0.61 : 0.17)
    const cool = !warm && temperature > 0.58
    const armFade = 1 - 0.52 * Math.max(0, radius - 0.18)
    const dust = spread < -0.23 && spread > -0.59 ? 0.39 : 1
    const intensity = core
      ? 0.071 + 0.16 * luminous
      : field
        ? 0.038 + 0.38 * luminous ** 3
        : (0.16 + 0.65 * luminous) * armFade * dust * (1 - 0.12 * arm)

    const offset = index * particleStride
    buffer[offset] = major
    buffer[offset + 1] = major * eccentricity
    buffer[offset + 2] = orientation
    buffer[offset + 3] = phase
    buffer[offset + 4] = field ? 0.00006 : Math.min(0.009, 0.0024 / (radius + 0.31))
    buffer[offset + 5] = size
    const thickness = field ? 0.34 : core ? 0.021 : 0.045 + 0.027 * radius
    buffer[offset + 6] = (random() + random() - 1) * thickness
    buffer[offset + 7] = intensity
    buffer[offset + 8] = warm ? 0.77 : cool ? 0.44 : 0.64
    buffer[offset + 9] = warm ? 0.61 : cool ? 0.64 : 0.69
    buffer[offset + 10] = warm ? 0.38 : cool ? 0.86 : 0.73
  }

  return buffer
}

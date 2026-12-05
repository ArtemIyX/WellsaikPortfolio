export type GalaxyComposition = 'viewport' | 'centered'

/** Compose in CSS space so rounding and quality caps never distort the galaxy. */
export function writeViewProjection(
  matrix: Float32Array,
  cssWidth: number,
  cssHeight: number,
  elapsedSeconds = 0,
  composition: GalaxyComposition = 'viewport',
) {
  const aspect = cssWidth / cssHeight
  // Keep the framing in sync with the centered WebP placement in GalaxyBackground.css.
  const scaleY = Math.min(1.17, 0.91 * aspect)
  const scaleX = scaleY / aspect
  const inclination = 0.72
  const tilt = 0.17
  const cosTilt = Math.cos(tilt)
  const sinTilt = Math.sin(tilt)
  const rotation = elapsedSeconds * 0.0016
  const cos = Math.cos(rotation)
  const sin = Math.sin(rotation)

  matrix.fill(0)
  matrix[0] = scaleX * (cosTilt * cos - sinTilt * inclination * sin)
  matrix[1] = scaleY * (sinTilt * cos + cosTilt * inclination * sin)
  matrix[4] = scaleX * (-cosTilt * sin - sinTilt * inclination * cos)
  matrix[5] = scaleY * (-sinTilt * sin + cosTilt * inclination * cos)
  matrix[8] = -scaleX * sinTilt
  matrix[9] = scaleY * cosTilt
  if (composition === 'viewport') {
    matrix[12] = 2 * Math.max(0.06, Math.min(0.17, 0.38 - 0.29 / aspect))
    const portraitRise = Math.max(0, Math.min(0.375, 1.5 * (1 - aspect)))
    matrix[13] = Math.max(-0.11, Math.min(0.12, 0.28 * aspect - 0.27)) + 2 * portraitRise
  }
  matrix[15] = 1
}

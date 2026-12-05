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
  const portrait = Math.min(1, Math.max(0, (1.2 - aspect) / 0.45))
  const scaleY = 1.26 * Math.min(1, aspect / 1.36)
  const scaleX = scaleY / aspect
  const inclination = 0.55
  const tilt = 0.11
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
    matrix[12] = 0.43 - 0.16 * portrait
    matrix[13] = -0.035 + 0.115 * portrait
  }
  matrix[15] = 1
}

const radiansPerDegree = Math.PI / 180
const kiloparsecsPerUnit = 16

export const barAngle = -0.62

// Wegg, Gerhard & Portail (2015), two-component bar. The camera uses a 30° bar
// azimuth within the reported 28–33° range. https://arxiv.org/abs/1504.01401
export const barHalfLength = 5 / kiloparsecsPerUnit
const skyRotation = barAngle + 30 * radiansPerDegree

// Bovy & Rix (2013), mass-weighted exponential disk. https://arxiv.org/abs/1309.0809
const diskScaleKpc = 2.15

// Reid et al. (2019), Table 2 and §III. https://arxiv.org/html/1910.03357
// Kink values and one-sigma widths are the published central estimates.
// Display ranges and weights frame the galaxy. Some extend past the measured azimuths.
const spiralArms = [
  {
    name: 'Scutum–Centaurus',
    kinkAzimuth: 23,
    kinkRadiusKpc: 4.91,
    pitchBefore: 14.1,
    pitchAfter: 12.1,
    widthKpc: 0.23,
    fromAzimuth: -274,
    toAzimuth: 104,
    cumulativeWeight: 0.35,
    brightness: 1,
  },
  {
    name: 'Perseus',
    kinkAzimuth: 40,
    kinkRadiusKpc: 8.87,
    pitchBefore: 10.3,
    pitchAfter: 8.7,
    widthKpc: 0.35,
    fromAzimuth: -176,
    toAzimuth: 215,
    cumulativeWeight: 0.7,
    brightness: 0.85,
  },
  {
    name: 'Sagittarius–Carina',
    kinkAzimuth: 24,
    kinkRadiusKpc: 6.04,
    pitchBefore: 17.1,
    pitchAfter: 1.0,
    widthKpc: 0.27,
    fromAzimuth: -122,
    toAzimuth: 97,
    cumulativeWeight: 0.88,
    brightness: 0.52,
  },
  {
    name: 'Outer',
    kinkAzimuth: 18,
    kinkRadiusKpc: 12.24,
    pitchBefore: 3.0,
    pitchAfter: 9.4,
    widthKpc: 0.65,
    fromAzimuth: -104,
    toAzimuth: 71,
    cumulativeWeight: 0.97,
    brightness: 0.58,
  },
  {
    name: 'Norma',
    kinkAzimuth: 18,
    kinkRadiusKpc: 4.46,
    pitchBefore: -1.0,
    pitchAfter: 19.5,
    widthKpc: 0.14,
    fromAzimuth: 5,
    toAzimuth: 54,
    cumulativeWeight: 1,
    brightness: 0.42,
  },
] as const

type Random = () => number

export function sampleDiskRadius(random: Random) {
  // For Σ(R) ∝ exp(−R/h), annuli contribute R exp(−R/h). Two independent
  // exponential draws with scale h sample that radial distribution.
  const radiusKpc = -diskScaleKpc * (Math.log1p(-random()) + Math.log1p(-random()))
  return radiusKpc / kiloparsecsPerUnit
}

export function sampleSpiralArm(random: Random) {
  const selector = random()
  const arm =
    spiralArms.find(({ cumulativeWeight }) => selector < cumulativeWeight) ?? spiralArms[0]
  const progress = random()
  const azimuthDegrees = arm.fromAzimuth + (arm.toAzimuth - arm.fromAzimuth) * progress
  const azimuth = azimuthDegrees * radiansPerDegree
  const kinkAzimuth = arm.kinkAzimuth * radiansPerDegree
  const pitch =
    (azimuthDegrees < arm.kinkAzimuth ? arm.pitchBefore : arm.pitchAfter) * radiansPerDegree

  // Reid Eq. 1 uses Galactic azimuth β. Solve ln(R/Rk) = −(β−βk)tan(ψ) for R.
  const radiusKpc = arm.kinkRadiusKpc * Math.exp(-(azimuth - kinkAzimuth) * Math.tan(pitch))
  // Reid's Gaussian width is measured perpendicular to the fitted arm and grows
  // by 42 pc per kpc. Apply the Gaussian sample along the normal to the spiral.
  const widthKpc = arm.widthKpc + 0.042 * (radiusKpc - arm.kinkRadiusKpc)
  const widthSample = Math.sqrt(-2 * Math.log1p(-random())) * Math.cos(2 * Math.PI * random())
  const offsetKpc = widthKpc * widthSample
  const radialKpc = radiusKpc + offsetKpc * Math.cos(pitch)
  const tangentialKpc = -offsetKpc * Math.sin(pitch)

  // Display lighting emphasizes stellar knots and dust along an edge of each arm.
  const dustCenter = -0.66 + 0.32 * Math.sin(azimuth * 5 + kinkAzimuth)
  const dustDepth = 0.42 + 0.31 * Math.sin(azimuth * 4.4) ** 2
  const dust = 1 - dustDepth * Math.exp(-(((widthSample - dustCenter) / 0.28) ** 2))
  const knots = 0.78 + 0.22 * Math.cos(azimuth * 7) * Math.sin(azimuth * 10.5)
  const outerFade = 0.3 + 0.7 * Math.min(1, (progress * 5) ** 1.4)
  return {
    radius: Math.hypot(radialKpc, tangentialKpc) / kiloparsecsPerUnit,
    angle: skyRotation - azimuth + Math.atan2(tangentialKpc, radialKpc),
    structure: arm.brightness * outerFade * knots * dust,
  }
}

import type { GalaxySize, GalaxyTier } from '../protocol'

export const galaxyBudgets = {
  low: { particles: 12_000, maxDpr: 1, maxPixels: 850_000, targetFps: 20 },
  medium: { particles: 40_000, maxDpr: 1.25, maxPixels: 1_600_000, targetFps: 30 },
  high: { particles: 90_000, maxDpr: 1.5, maxPixels: 3_000_000, targetFps: 30 },
} as const

export interface FramebufferCaps {
  maxDpr: number
  maxPixels: number
}

interface FramebufferLimits {
  width: number
  height: number
}

export function framebufferSize(
  size: GalaxySize,
  tier: GalaxyTier,
  limits: FramebufferLimits,
  caps: FramebufferCaps = galaxyBudgets[tier],
) {
  const { cssWidth, cssHeight, devicePixelRatio } = size
  if (
    ![
      cssWidth,
      cssHeight,
      devicePixelRatio,
      limits.width,
      limits.height,
      caps.maxDpr,
      caps.maxPixels,
    ].every((value) => Number.isFinite(value) && value > 0) ||
    limits.width < 1 ||
    limits.height < 1 ||
    caps.maxPixels < 1
  )
    return undefined

  const budget = galaxyBudgets[tier]
  const maxPixels = Math.floor(Math.min(budget.maxPixels, caps.maxPixels))
  const scale = Math.min(
    devicePixelRatio,
    budget.maxDpr,
    caps.maxDpr,
    Math.sqrt(maxPixels / (cssWidth * cssHeight)),
    limits.width / cssWidth,
    limits.height / cssHeight,
  )
  const width = Math.min(maxPixels, Math.max(1, Math.floor(cssWidth * scale)))
  const height = Math.min(Math.floor(maxPixels / width), Math.max(1, Math.floor(cssHeight * scale)))
  const pointScale = Math.min(width / cssWidth, height / cssHeight)
  return { width, height, pointScale }
}

const windowDuration = 3_000
const headroomDuration = 10_000
const changeCooldown = 5_000
const stallDuration = 1_000

interface QualityState {
  tier: GalaxyTier
  windowStart: number
  lastSample: number
  lastChange: number
  headroomStart: number | undefined
  samples: number
  missed: number
  work: number
}

interface QualitySample {
  now: number
  missed: boolean
  frameMs: number
  budgetMs: number
}

export function createQualityState(tier: GalaxyTier, now: number): QualityState {
  return {
    tier,
    windowStart: now,
    lastSample: now,
    lastChange: now - changeCooldown,
    headroomStart: undefined,
    samples: 0,
    missed: 0,
    work: 0,
  }
}

export function sampleQuality(state: QualityState, sample: QualitySample): QualityState {
  const { now, missed, frameMs, budgetMs } = sample
  if (
    !Number.isFinite(now) ||
    now < state.lastSample ||
    !Number.isFinite(budgetMs) ||
    budgetMs <= 0 ||
    !Number.isFinite(frameMs) ||
    frameMs < 0
  )
    return state

  const paused = now - state.lastSample > stallDuration
  const windowStart = paused ? now : state.windowStart
  const ratio = frameMs / budgetMs
  const headroomStart =
    missed || ratio >= 0.5 ? undefined : paused ? now : (state.headroomStart ?? now)
  const samples = (paused ? 0 : state.samples) + 1
  const late = (paused ? 0 : state.missed) + Number(missed)
  const work = (paused ? 0 : state.work) + ratio
  const windowComplete = now - windowStart >= windowDuration
  const coolingDown = now - state.lastChange < changeCooldown
  let tier = state.tier

  if (!coolingDown) {
    if (windowComplete && (late / samples > 0.15 || work / samples > 0.7)) {
      tier = state.tier === 'high' ? 'medium' : 'low'
    } else if (headroomStart !== undefined && now - headroomStart >= headroomDuration) {
      tier = state.tier === 'low' ? 'medium' : 'high'
    }
  }

  if (tier !== state.tier) return { ...createQualityState(tier, now), lastChange: now }
  return {
    tier,
    windowStart: windowComplete ? now : windowStart,
    lastSample: now,
    lastChange: state.lastChange,
    headroomStart,
    samples: windowComplete ? 0 : samples,
    missed: windowComplete ? 0 : late,
    work: windowComplete ? 0 : work,
  }
}

export type GalaxyTier = 'low' | 'medium' | 'high'

export interface GalaxySize {
  cssWidth: number
  cssHeight: number
  devicePixelRatio: number
}

export interface GalaxyConfig {
  seed: number
  initialTier: GalaxyTier
  maxDpr: number
  maxPixels: number
  targetFps: number
  reducedMotion: boolean
  initialExposure: number
}

export type GalaxyCommand =
  | { type: 'init'; generation: number; canvas: OffscreenCanvas; size: GalaxySize; config: GalaxyConfig }
  | { type: 'resize'; generation: number; size: GalaxySize }
  | { type: 'exposure'; generation: number; value: number }
  | { type: 'visibility'; generation: number; visible: boolean }
  | { type: 'motion'; generation: number; paused: boolean; reducedMotion: boolean }
  | { type: 'dispose'; generation: number }

export type GalaxyEvent =
  | { type: 'ready'; generation: number; tier: GalaxyTier }
  | { type: 'first-frame'; generation: number }
  | {
      type: 'quality'
      generation: number
      tier: GalaxyTier
      frameMs: number
      particles: number
      width: number
      height: number
    }
  | { type: 'context-lost'; generation: number }
  | { type: 'context-restored'; generation: number }
  | { type: 'error'; generation: number; message: string; recoverable: boolean }
  | { type: 'disposed'; generation: number }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isGeneration(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isNonnegative(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0
}

function isPositive(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0
}

function isTier(value: unknown): value is GalaxyTier {
  return value === 'low' || value === 'medium' || value === 'high'
}

function isExposure(value: unknown): value is number {
  return isNonnegative(value) && value <= 1
}

function isSize(value: unknown): value is GalaxySize {
  return (
    isRecord(value) &&
    isNonnegative(value.cssWidth) &&
    isNonnegative(value.cssHeight) &&
    isPositive(value.devicePixelRatio)
  )
}

function isConfig(value: unknown): value is GalaxyConfig {
  return (
    isRecord(value) &&
    isNonnegative(value.seed) &&
    Number.isInteger(value.seed) &&
    value.seed <= 0xffffffff &&
    isTier(value.initialTier) &&
    isPositive(value.maxDpr) &&
    isPositive(value.maxPixels) &&
    isPositive(value.targetFps) &&
    typeof value.reducedMotion === 'boolean' &&
    isExposure(value.initialExposure)
  )
}

export function isGalaxyCommand(value: unknown): value is GalaxyCommand {
  if (!isRecord(value) || !isGeneration(value.generation)) return false
  switch (value.type) {
    case 'init':
      return (
        typeof OffscreenCanvas === 'function' &&
        value.canvas instanceof OffscreenCanvas &&
        isSize(value.size) &&
        isConfig(value.config)
      )
    case 'resize':
      return isSize(value.size)
    case 'exposure':
      return isExposure(value.value)
    case 'visibility':
      return typeof value.visible === 'boolean'
    case 'motion':
      return typeof value.paused === 'boolean' && typeof value.reducedMotion === 'boolean'
    case 'dispose':
      return true
    default:
      return false
  }
}

export function isGalaxyEvent(value: unknown): value is GalaxyEvent {
  if (!isRecord(value) || !isGeneration(value.generation)) return false
  switch (value.type) {
    case 'ready':
      return isTier(value.tier)
    case 'first-frame':
    case 'context-lost':
    case 'context-restored':
    case 'disposed':
      return true
    case 'quality':
      return (
        isTier(value.tier) &&
        isNonnegative(value.frameMs) &&
        isPositive(value.particles) &&
        isPositive(value.width) &&
        isPositive(value.height)
      )
    case 'error':
      return typeof value.message === 'string' && typeof value.recoverable === 'boolean'
    default:
      return false
  }
}

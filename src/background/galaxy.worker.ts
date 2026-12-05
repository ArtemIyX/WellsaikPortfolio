import { isGalaxyCommand, type GalaxyCommand, type GalaxyConfig, type GalaxyEvent, type GalaxySize, type GalaxyTier } from './protocol'
import { createQualityState, galaxyBudgets, sampleQuality } from './renderer/quality'
import { GalaxyRenderer } from './renderer/webgl'

type InitCommand = Extract<GalaxyCommand, { type: 'init' }>
type WorkerEvent<T = GalaxyEvent> = T extends GalaxyEvent ? Omit<T, 'generation'> : never

interface WorkerOptions {
  now(): number
  schedule(callback: (now: number) => void, delayMs: number): () => void
  send(event: GalaxyEvent): void
  createRenderer(gl: WebGL2RenderingContext, seed: number): Pick<GalaxyRenderer, 'resize' | 'draw' | 'dispose'>
}

export class GalaxyWorkerSession {
  readonly #canvas: OffscreenCanvas
  readonly #config: GalaxyConfig
  readonly #generation: number
  #size: GalaxySize
  #quality: ReturnType<typeof createQualityState>
  #renderer?: ReturnType<WorkerOptions['createRenderer']>
  #gl?: WebGL2RenderingContext
  #paused = false
  #reducedMotion: boolean
  #visible = false
  #lost = false
  #recovered = false
  #closed = false
  #firstFramePending = true
  #needsRedraw = true
  #needsResize = true
  #cancelFrame?: () => void
  #activeTimeMs = 0
  #previousFrame?: number
  #deadline?: number
  #exposure: number
  #targetExposure: number
  #exposureStart: number
  #exposureSince = 0
  #reportedTier?: GalaxyTier
  #lowWindow?: { since: number; frames: number; missed: number }

  constructor(command: InitCommand, private readonly options: WorkerOptions) {
    this.#canvas = command.canvas
    this.#config = command.config
    this.#generation = command.generation
    this.#size = command.size
    this.#quality = createQualityState(command.config.initialTier, options.now())
    this.#reducedMotion = command.config.reducedMotion
    this.#exposure = command.config.initialExposure
    this.#targetExposure = command.config.initialExposure
    this.#exposureStart = command.config.initialExposure
  }

  start() {
    this.#canvas.addEventListener('webglcontextlost', this.#onContextLost)
    this.#canvas.addEventListener('webglcontextrestored', this.#onContextRestored)

    try {
      const gl = this.#canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
      })
      if (!gl) {
        this.#fail('Worker WebGL2 is unavailable.')
        return
      }
      this.#gl = gl
      this.#renderer = this.options.createRenderer(gl, this.#config.seed)
      this.#send({ type: 'ready', tier: this.#quality.tier })
    } catch (error) {
      this.#fail('Galaxy setup failed.', error)
    }
  }

  receive(command: GalaxyCommand) {
    if (this.#closed || command.generation !== this.#generation) return

    switch (command.type) {
      case 'resize': {
        const { cssWidth, cssHeight } = command.size
        this.#size = command.size
        this.#needsResize = true
        this.#needsRedraw = true
        if (!cssWidth || !cssHeight) this.#stopCadence()
        break
      }
      case 'exposure':
        this.#exposureStart = this.#exposure
        this.#targetExposure = command.value
        this.#exposureSince = this.#activeTimeMs
        if (!this.#isAnimated()) this.#exposure = command.value
        this.#needsRedraw = true
        break
      case 'visibility':
        if (this.#visible !== command.visible) this.#stopCadence()
        this.#visible = command.visible
        break
      case 'motion': {
        const wasAnimated = this.#isAnimated()
        this.#paused = command.paused
        this.#reducedMotion = command.reducedMotion
        if (wasAnimated !== this.#isAnimated()) this.#stopCadence()
        break
      }
      case 'dispose':
        this.#release()
        this.#send({ type: 'disposed' })
        return
      case 'init':
        return
    }

    this.#queueFrame()
  }

  #isAnimated() {
    return this.#visible && !this.#paused && !this.#reducedMotion
  }

  #canDraw() {
    return (
      !this.#closed &&
      !this.#lost &&
      this.#renderer !== undefined &&
      this.#visible &&
      this.#size.cssWidth > 0 &&
      this.#size.cssHeight > 0
    )
  }

  #frameBudget() {
    return 1000 / Math.min(this.#config.targetFps, galaxyBudgets[this.#quality.tier].targetFps)
  }

  #queueFrame() {
    if (
      this.#cancelFrame ||
      !this.#canDraw() ||
      (!this.#isAnimated() && !this.#needsRedraw)
    ) return
    const delay = Math.max(0, (this.#deadline ?? 0) - this.options.now())
    this.#cancelFrame = this.options.schedule(this.#frame, delay)
  }

  #stopCadence() {
    this.#cancelFrame?.()
    this.#cancelFrame = undefined
    this.#previousFrame = undefined
    this.#deadline = undefined
    this.#lowWindow = undefined
    this.#quality = createQualityState(this.#quality.tier, this.options.now())
  }

  #frame = (now: number) => {
    this.#cancelFrame = undefined
    if (!this.#canDraw()) return
    const gl = this.#gl
    const renderer = this.#renderer
    if (!gl || !renderer) return
    if (gl.isContextLost()) {
      this.#markLost()
      return
    }

    const animated = this.#isAnimated()
    const budget = this.#frameBudget()
    const deadline = this.#deadline
    // Allow sub-millisecond browser cadence jitter without accumulating extra draws.
    if (animated && deadline !== undefined && now + 0.75 < deadline) {
      this.#queueFrame()
      return
    }

    const elapsed = this.#previousFrame === undefined ? 0 : now - this.#previousFrame
    this.#previousFrame = animated ? now : undefined
    this.#deadline = animated ? Math.max(deadline ?? now, now - 0.75) + budget : undefined
    if (animated) this.#activeTimeMs += Math.max(0, Math.min(100, elapsed))

    const fraction = Math.min(1, (this.#activeTimeMs - this.#exposureSince) / 220)
    const weight = fraction * fraction * (3 - 2 * fraction)
    this.#exposure = animated
      ? this.#exposureStart + (this.#targetExposure - this.#exposureStart) * weight
      : this.#targetExposure
    if (!animated) this.#exposureStart = this.#targetExposure

    try {
      const tier = this.#quality.tier
      const started = this.options.now()
      if (this.#needsResize) {
        if (!renderer.resize(this.#size, tier, this.#config)) {
          if (gl.isContextLost()) this.#markLost()
          else this.#fail('Galaxy drawing buffer is unavailable.')
          return
        }
        this.#needsResize = false
      }
      renderer.draw(this.#activeTimeMs / 1000, this.#exposure)
      const frameMs = Math.max(0, this.options.now() - started)
      if (gl.isContextLost()) {
        this.#markLost()
        return
      }
      this.#needsRedraw = false

      if (this.#firstFramePending) {
        this.#firstFramePending = false
        this.#send({ type: 'first-frame' })
      }
      if (import.meta.env.DEV && this.#reportedTier !== tier) {
        this.#reportedTier = tier
        this.#send({
          type: 'quality',
          tier,
          frameMs,
          particles: galaxyBudgets[tier].particles,
          width: gl.drawingBufferWidth,
          height: gl.drawingBufferHeight,
        })
      }

      if (animated && elapsed > 0) {
        const missed = elapsed > budget * 1.5 || frameMs > budget
        this.#quality = sampleQuality(this.#quality, { now, missed, frameMs, budgetMs: budget })
        if (tier !== this.#quality.tier) {
          this.#needsResize = true
          this.#deadline = now + this.#frameBudget()
          this.#lowWindow = undefined
        } else if (tier === 'low') {
          const samples = this.#lowWindow ??= { since: now, frames: 0, missed: 0 }
          samples.frames++
          if (missed) samples.missed++
          if (now - samples.since >= 3_000) {
            if (samples.frames >= 8 && samples.missed / samples.frames > 0.15) {
              this.#fail('Galaxy could not sustain the lowest frame budget.')
              return
            }
            this.#lowWindow = undefined
          }
        }
      }
    } catch (error) {
      if (gl.isContextLost()) this.#markLost()
      else this.#fail('Galaxy drawing failed.', error)
      return
    }

    this.#queueFrame()
  }

  #onContextLost = (event: Event) => {
    event.preventDefault()
    this.#markLost()
  }

  #markLost() {
    if (this.#closed || this.#lost) return
    if (this.#recovered) {
      this.#fail('Galaxy context was lost again after recovery.')
      return
    }
    this.#lost = true
    this.#stopCadence()
    this.#send({ type: 'context-lost' })
  }

  #onContextRestored = () => {
    if (this.#closed || !this.#lost || this.#recovered || !this.#gl) return
    this.#recovered = true
    try {
      this.#renderer?.dispose()
      this.#renderer = this.options.createRenderer(this.#gl, this.#config.seed)
      this.#lost = false
      this.#firstFramePending = true
      this.#needsResize = true
      this.#needsRedraw = true
      this.#send({ type: 'context-restored' })
      this.#queueFrame()
    } catch (error) {
      this.#fail('Galaxy context could not recover.', error)
    }
  }

  #fail(message: string, error?: unknown) {
    if (error instanceof Error && import.meta.env.DEV) message += ' ' + error.message
    this.#release()
    this.#send({ type: 'error', message, recoverable: false })
  }

  #release() {
    this.#closed = true
    this.#stopCadence()
    this.#canvas.removeEventListener('webglcontextlost', this.#onContextLost)
    this.#canvas.removeEventListener('webglcontextrestored', this.#onContextRestored)
    this.#renderer?.dispose()
    this.#renderer = undefined
    this.#gl = undefined
  }

  #send(event: WorkerEvent) {
    this.options.send({ ...event, generation: this.#generation })
  }
}

if (typeof document === 'undefined' && typeof globalThis.postMessage === 'function') {
  let session: GalaxyWorkerSession | undefined
  let useAnimationFrame = typeof globalThis.requestAnimationFrame === 'function' &&
    typeof globalThis.cancelAnimationFrame === 'function'

  globalThis.addEventListener('message', ({ data }: MessageEvent<unknown>) => {
    if (!isGalaxyCommand(data)) return
    if (data.type === 'init') {
      if (session) return
      session = new GalaxyWorkerSession(data, {
        now: () => performance.now(),
        schedule(callback, delay) {
          if (useAnimationFrame) {
            try {
              const frame = globalThis.requestAnimationFrame(callback)
              return () => globalThis.cancelAnimationFrame(frame)
            } catch {
              useAnimationFrame = false
            }
          }
          const timer = globalThis.setTimeout(() => callback(performance.now()), delay)
          return () => globalThis.clearTimeout(timer)
        },
        send: (event) => globalThis.postMessage(event),
        createRenderer: (gl, seed) => new GalaxyRenderer(gl, seed),
      })
      session.start()
    } else {
      session?.receive(data)
    }
  })
}

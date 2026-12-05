import { isGalaxyEvent, type GalaxyCommand, type GalaxySize } from './protocol'

export interface GalaxyState {
  phase: 'fallback' | 'starting' | 'ready' | 'lost' | 'disposed'
  reducedMotion: boolean
  paused: boolean
  canPause: boolean
}

interface GalaxyControllerOptions {
  canvas: HTMLCanvasElement
  host: HTMLElement
  onStateChange(state: Readonly<GalaxyState>): void
  onCanvasInvalidated?(): void
  initialExposure?: number
  seed?: number
}

type WorkerPort = Pick<Worker, 'onmessage' | 'onerror' | 'onmessageerror' | 'terminate'> & {
  postMessage(command: GalaxyCommand, transfer: Transferable[]): void
}
type WorkerFactory = () => WorkerPort | undefined

const pauseKey = 'portfolio-engine:galaxy-paused'
const reducedMotionQuery = '(prefers-reduced-motion: reduce)'
const defaultSeed = 0x706f7274
let nextGeneration = 0

function createWorker() {
  if (typeof Worker === 'function')
    return new Worker(new URL('./galaxy.worker.ts', import.meta.url), { type: 'module' })
}

function sameSize(left: GalaxySize, right: GalaxySize) {
  return (
    left.cssWidth === right.cssWidth &&
    left.cssHeight === right.cssHeight &&
    left.devicePixelRatio === right.devicePixelRatio
  )
}

export class GalaxyController {
  #state: GalaxyState = { phase: 'fallback', paused: false, reducedMotion: false, canPause: false }
  #generation = ++nextGeneration
  #exposure: number
  #started = false
  #transferred = false
  #worker?: WorkerPort
  #size?: GalaxySize
  #observer?: ResizeObserver
  #motion?: MediaQueryList
  #dpr?: MediaQueryList
  #resizeFrame?: number
  #startupTimer?: number
  #recoveryTimer?: number
  #disposeTimer?: number

  constructor(
    private readonly options: GalaxyControllerOptions,
    private readonly workerFactory: WorkerFactory = createWorker,
  ) {
    const exposure = options.initialExposure
    this.#exposure = exposure === undefined || !Number.isFinite(exposure) ? 1 : Math.max(0, Math.min(1, exposure))
  }

  get state(): Readonly<GalaxyState> {
    return this.#state
  }

  #update(changes: Partial<Omit<GalaxyState, 'canPause'>>) {
    const updated = { ...this.#state, ...changes }
    updated.canPause = updated.phase === 'ready' && !updated.reducedMotion
    if (
      updated.phase === this.#state.phase &&
      updated.reducedMotion === this.#state.reducedMotion &&
      updated.paused === this.#state.paused
    ) return
    this.#state = updated
    this.options.onStateChange(updated)
  }

  start() {
    if (this.#started || this.#state.phase === 'disposed') return
    this.#started = true

    const { canvas, host } = this.options
    if (typeof canvas.transferControlToOffscreen !== 'function') return
    try {
      this.#worker = this.workerFactory()
      if (!this.#worker) return

      this.#worker.onmessage = ({ data }: MessageEvent<unknown>) => this.#onWorkerMessage(data)
      this.#worker.onerror = (event) => {
        event.preventDefault()
        this.#workerFailed()
      }
      this.#worker.onmessageerror = () => this.#workerFailed()

      this.#motion = window.matchMedia(reducedMotionQuery)
      this.#motion.addEventListener('change', this.#onMotionChange)
      document.addEventListener('visibilitychange', this.#onVisibilityChange)
      window.addEventListener('resize', this.#queueResize)
      if (typeof ResizeObserver === 'function') {
        this.#observer = new ResizeObserver(this.#queueResize)
        this.#observer.observe(host)
      }

      const size = this.#measure()
      this.#size = size
      this.#observeDpr(size.devicePixelRatio)
      let paused = this.#state.paused
      try {
        paused = sessionStorage.getItem(pauseKey) === '1'
      } catch {
        // Session persistence may be unavailable.
      }
      this.#update({ phase: 'starting', paused, reducedMotion: this.#motion.matches })
      if (!this.#worker || this.state.phase !== 'starting') return

      const offscreen = canvas.transferControlToOffscreen()
      this.#transferred = true
      const constrained = size.cssWidth < 720 || size.cssWidth < size.cssHeight || this.#state.reducedMotion
      this.#send({
        type: 'init',
        generation: this.#generation,
        canvas: offscreen,
        size,
        config: {
          seed: (this.options.seed ?? defaultSeed) >>> 0,
          initialTier: constrained ? 'low' : 'medium',
          maxDpr: 1.5,
          maxPixels: 3_000_000,
          targetFps: 30,
          reducedMotion: this.#state.reducedMotion,
          initialExposure: this.#exposure,
        },
      }, [offscreen])
      this.#sendMotion()
      this.#onVisibilityChange()
    } catch {
      this.#workerFailed()
    }
  }

  setExposure(value: number) {
    if (!Number.isFinite(value)) return
    const exposure = Math.max(0, Math.min(1, value))
    if (exposure === this.#exposure) return
    this.#exposure = exposure
    this.#send({ type: 'exposure', generation: this.#generation, value: exposure })
  }

  setPaused(paused: boolean) {
    if (this.#state.phase === 'disposed' || paused === this.#state.paused) return
    try {
      sessionStorage.setItem(pauseKey, paused ? '1' : '0')
    } catch {
      // Pause remains available in memory.
    }
    this.#update({ paused })
    this.#sendMotion()
  }

  dispose() {
    if (this.#state.phase === 'disposed') return
    this.#stopObserving()
    this.#update({ phase: 'disposed' })
    if (!this.#worker) return
    this.#disposeTimer = window.setTimeout(() => this.#terminate(), 250)
    this.#send({ type: 'dispose', generation: this.#generation })
  }

  #measure(): GalaxySize {
    const { width, height } = this.options.host.getBoundingClientRect()
    return {
      cssWidth: Math.max(0, width),
      cssHeight: Math.max(0, height),
      devicePixelRatio: window.devicePixelRatio || 1,
    }
  }

  #observeDpr(dpr: number) {
    this.#dpr?.removeEventListener('change', this.#queueResize)
    this.#dpr = window.matchMedia(`(resolution: ${dpr}dppx)`)
    this.#dpr.addEventListener('change', this.#queueResize)
  }

  #queueResize = () => {
    if (!this.#worker || this.#resizeFrame !== undefined) return
    this.#resizeFrame = window.requestAnimationFrame(() => {
      this.#resizeFrame = undefined
      if (!this.#worker) return
      const size = this.#measure()
      if (this.#size && sameSize(this.#size, size)) return

      if (this.#size?.devicePixelRatio !== size.devicePixelRatio)
        this.#observeDpr(size.devicePixelRatio)
      this.#size = size
      this.#send({ type: 'resize', generation: this.#generation, size })
      this.#updateStartupTimer()
    })
  }

  #onMotionChange = () => {
    this.#update({ reducedMotion: this.#motion?.matches ?? false })
    this.#sendMotion()
  }

  #sendMotion() {
    this.#send({
      type: 'motion',
      generation: this.#generation,
      paused: this.#state.paused,
      reducedMotion: this.#state.reducedMotion,
    })
  }

  #onVisibilityChange = () => {
    this.#send({
      type: 'visibility',
      generation: this.#generation,
      visible: document.visibilityState !== 'hidden',
    })
    this.#updateStartupTimer()
  }

  #updateStartupTimer() {
    if (this.#state.phase !== 'starting') return
    const canDraw = this.#size && this.#size.cssWidth > 0 && this.#size.cssHeight > 0
    if (!canDraw || document.visibilityState === 'hidden') {
      window.clearTimeout(this.#startupTimer)
      this.#startupTimer = undefined
    } else {
      this.#startupTimer ??= window.setTimeout(() => this.#workerFailed(), 3_000)
    }
  }

  #send(command: GalaxyCommand, transfer: Transferable[] = []) {
    try {
      this.#worker?.postMessage(command, transfer)
    } catch {
      this.#workerFailed()
    }
  }

  #onWorkerMessage(data: unknown) {
    if (!isGalaxyEvent(data) || data.generation !== this.#generation || !this.#worker) return
    if (this.#state.phase === 'disposed') {
      if (data.type === 'disposed') this.#terminate()
      return
    }

    switch (data.type) {
      case 'first-frame':
        if (this.#state.phase !== 'starting' && this.#state.phase !== 'lost') return
        window.clearTimeout(this.#startupTimer)
        window.clearTimeout(this.#recoveryTimer)
        this.#startupTimer = undefined
        this.#recoveryTimer = undefined
        this.#update({ phase: 'ready' })
        break
      case 'context-lost':
        this.#waitForRecovery()
        break
      case 'context-restored':
        if (this.#state.phase !== 'lost') return
        window.clearTimeout(this.#recoveryTimer)
        this.#recoveryTimer = undefined
        this.#update({ phase: 'starting' })
        this.#updateStartupTimer()
        break
      case 'error':
        if (data.recoverable) this.#waitForRecovery()
        else this.#workerFailed()
        break
      case 'disposed':
        this.#workerFailed()
        break
    }
  }

  #waitForRecovery() {
    window.clearTimeout(this.#startupTimer)
    this.#startupTimer = undefined
    this.#update({ phase: 'lost' })
    if (this.#worker && this.#state.phase === 'lost')
      this.#recoveryTimer ??= window.setTimeout(() => this.#workerFailed(), 4_000)
  }

  #workerFailed() {
    this.#terminate()
    if (this.#state.phase === 'disposed') return
    this.#stopObserving()
    this.#update({ phase: 'fallback' })
    if (this.#transferred) {
      this.#transferred = false
      this.options.onCanvasInvalidated?.()
    }
  }

  #stopObserving() {
    this.#observer?.disconnect()
    this.#observer = undefined
    this.#motion?.removeEventListener('change', this.#onMotionChange)
    this.#motion = undefined
    this.#dpr?.removeEventListener('change', this.#queueResize)
    this.#dpr = undefined
    document.removeEventListener('visibilitychange', this.#onVisibilityChange)
    window.removeEventListener('resize', this.#queueResize)

    if (this.#resizeFrame !== undefined) window.cancelAnimationFrame(this.#resizeFrame)
    this.#resizeFrame = undefined
    window.clearTimeout(this.#startupTimer)
    window.clearTimeout(this.#recoveryTimer)
    this.#startupTimer = undefined
    this.#recoveryTimer = undefined
  }

  #terminate() {
    window.clearTimeout(this.#disposeTimer)
    this.#disposeTimer = undefined
    if (!this.#worker) return
    this.#worker.onmessage = null
    this.#worker.onerror = null
    this.#worker.onmessageerror = null
    this.#worker.terminate()
    this.#worker = undefined
  }
}

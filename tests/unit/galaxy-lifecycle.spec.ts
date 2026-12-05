import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GalaxyController, type GalaxyState } from '../../src/background/GalaxyController'
import { GalaxyWorkerSession } from '../../src/background/galaxy.worker'
import { isGalaxyCommand, isGalaxyEvent, type GalaxyCommand, type GalaxyEvent } from '../../src/background/protocol'

class TestMediaQuery extends EventTarget {
  matches = false
  change(matches: boolean) {
    this.matches = matches
    this.dispatchEvent(new Event('change'))
  }
}

class TestPort {
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null
  onmessageerror: ((event: MessageEvent<unknown>) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null
  postMessage = vi.fn<(command: GalaxyCommand, transfer: Transferable[]) => void>()
  terminate = vi.fn<() => void>()

  receive(event: GalaxyEvent | object) {
    this.onmessage?.(new MessageEvent('message', { data: event }))
  }

  get generation() {
    const init = this.messages[0]
    if (init?.type !== 'init') throw new Error('Expected worker init')
    return init.generation
  }

  get messages() {
    return this.postMessage.mock.calls.map(([command]) => command)
  }
}

describe('galaxy controller', () => {
  let controller: GalaxyController | undefined
  let dpr: number
  let visibility: DocumentVisibilityState
  let motion: TestMediaQuery
  let queries: Map<string, TestMediaQuery>

  beforeEach(() => {
    vi.useFakeTimers()
    sessionStorage.clear()
    dpr = 1
    visibility = 'visible'
    motion = new TestMediaQuery()
    queries = new Map([['(prefers-reduced-motion: reduce)', motion]])
    vi.stubGlobal('matchMedia', (query: string) => {
      if (!queries.has(query)) queries.set(query, new TestMediaQuery())
      return queries.get(query)
    })
    vi.spyOn(window, 'devicePixelRatio', 'get').mockImplementation(() => dpr)
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  })

  afterEach(() => {
    controller?.dispose()
    vi.advanceTimersByTime(500)
    controller = undefined
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  function setup(width = 1280, height = 720) {
    const host = document.createElement('div')
    const canvas = document.createElement('canvas')
    const transferred = { width, height }
    const bounds = vi.spyOn(host, 'getBoundingClientRect')
    bounds.mockReturnValue(new DOMRect(0, 0, width, height))
    const transfer = vi.fn<() => typeof transferred>(() => transferred)
    Object.defineProperty(canvas, 'transferControlToOffscreen', { configurable: true, value: transfer })
    const getContext = vi.spyOn(canvas, 'getContext')
    const port = new TestPort()
    const factory = vi.fn<() => TestPort>(() => port)
    const update = vi.fn<(state: Readonly<GalaxyState>) => void>()
    const invalidated = vi.fn<() => void>()
    const instance = new GalaxyController({
      canvas, host, onStateChange: update, onCanvasInvalidated: invalidated,
      initialExposure: 0.6,
    }, factory)
    controller = instance
    return { instance, canvas, bounds, transferred, transfer, getContext, port, factory, update, invalidated }
  }

  it('transfers exactly once and stays in fallback presentation until first-frame', () => {
    const { instance, port, transfer, transferred, getContext, factory } = setup()
    instance.start()
    instance.start()
    expect(factory).toHaveBeenCalledTimes(1)
    expect(transfer).toHaveBeenCalledTimes(1)
    expect(getContext).not.toHaveBeenCalled()
    expect(port.messages.map(({ type }) => type)).toEqual(['init', 'motion', 'visibility'])
    expect(port.postMessage).toHaveBeenNthCalledWith(1, expect.objectContaining({ canvas: transferred }), [transferred])
    port.receive({ type: 'ready', generation: port.generation, tier: 'medium' })
    port.receive({ type: 'first-frame', generation: port.generation + 1 })
    expect(instance.state.phase).toBe('starting')
    port.receive({ type: 'first-frame', generation: port.generation })
    expect(instance.state).toMatchObject({ phase: 'ready', canPause: true })
  })

  it('keeps the fixed image when worker capability is unavailable', () => {
    const { instance, canvas, transfer, factory, invalidated } = setup()
    Reflect.deleteProperty(canvas, 'transferControlToOffscreen')
    instance.start()
    expect(factory).not.toHaveBeenCalled()
    expect(transfer).not.toHaveBeenCalled()
    expect(invalidated).not.toHaveBeenCalled()
    expect(instance.state.phase).toBe('fallback')
  })

  it('falls back and invalidates a transferred canvas after startup expires', () => {
    const { instance, port, transfer, invalidated } = setup()
    instance.start()
    vi.advanceTimersByTime(2_999)
    expect(instance.state.phase).toBe('starting')
    vi.advanceTimersByTime(1)
    expect(instance.state.phase).toBe('fallback')
    expect(port.terminate).toHaveBeenCalledTimes(1)
    expect(invalidated).toHaveBeenCalledTimes(1)
    instance.start()
    expect(transfer).toHaveBeenCalledTimes(1)
  })

  it('suspends startup timing when hidden or measured at zero size', () => {
    visibility = 'hidden'
    const { instance, port, bounds } = setup(0, 0)
    instance.start()
    vi.advanceTimersByTime(5_000)
    expect(instance.state.phase).toBe('starting')
    visibility = 'visible'
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(5_000)
    expect(instance.state.phase).toBe('starting')
    bounds.mockReturnValue(new DOMRect(0, 0, 390, 844))
    window.dispatchEvent(new Event('resize'))
    vi.advanceTimersByTime(20)
    expect(port.messages.at(-1)).toMatchObject({ type: 'resize', size: { cssWidth: 390 } })
    vi.advanceTimersByTime(3_000)
    expect(instance.state.phase).toBe('fallback')
  })

  it('coalesces host and DPR events and renews the DPR listener', () => {
    const { instance, port, bounds } = setup()
    instance.start()
    dpr = 2
    bounds.mockReturnValue(new DOMRect(0, 0, 390, 844))
    queries.get('(resolution: 1dppx)')?.dispatchEvent(new Event('change'))
    window.dispatchEvent(new Event('resize'))
    window.dispatchEvent(new Event('resize'))
    vi.advanceTimersByTime(20)
    expect(port.messages.filter(({ type }) => type === 'resize')).toEqual([
      { type: 'resize', generation: port.generation, size: { cssWidth: 390, cssHeight: 844, devicePixelRatio: 2 } },
    ])
    dpr = 3
    queries.get('(resolution: 2dppx)')?.dispatchEvent(new Event('change'))
    vi.advanceTimersByTime(20)
    expect(port.messages.at(-1)).toMatchObject({ type: 'resize', size: { devicePixelRatio: 3 } })
  })

  it('persists manual pause without overriding reduced motion', () => {
    const { instance, port } = setup()
    sessionStorage.setItem('portfolio-engine:galaxy-paused', '1')
    motion.matches = true
    instance.start()
    port.receive({ type: 'first-frame', generation: port.generation })
    expect(instance.state).toMatchObject({ phase: 'ready', paused: true, reducedMotion: true, canPause: false })
    instance.setPaused(false)
    expect(port.messages.at(-1)).toMatchObject({ type: 'motion', paused: false, reducedMotion: true })
    expect(instance.state.canPause).toBe(false)
    expect(sessionStorage.getItem('portfolio-engine:galaxy-paused')).toBe('0')
    motion.change(false)
    expect(instance.state).toMatchObject({ reducedMotion: false, canPause: true })
    instance.setPaused(true)
    expect(port.messages.at(-1)).toMatchObject({ type: 'motion', paused: true, reducedMotion: false })
  })

  it('holds fallback through context recovery until the replacement frame', () => {
    const { instance, port } = setup()
    instance.start()
    const generation = port.generation
    port.receive({ type: 'first-frame', generation })
    port.receive({ type: 'context-lost', generation })
    expect(instance.state).toMatchObject({ phase: 'lost', canPause: false })
    visibility = 'hidden'
    document.dispatchEvent(new Event('visibilitychange'))
    port.receive({ type: 'context-restored', generation })
    vi.advanceTimersByTime(5_000)
    expect(instance.state.phase).toBe('starting')
    visibility = 'visible'
    document.dispatchEvent(new Event('visibilitychange'))
    port.receive({ type: 'first-frame', generation })
    expect(instance.state.phase).toBe('ready')
    port.receive({ type: 'context-lost', generation })
    vi.advanceTimersByTime(4_000)
    expect(instance.state.phase).toBe('fallback')
  })

  it('disposes after a matching acknowledgement or the bounded timeout', () => {
    const { instance, port } = setup()
    instance.start()
    instance.dispose()
    expect(instance.state.phase).toBe('disposed')
    expect(port.messages.at(-1)).toMatchObject({ type: 'dispose' })
    port.receive({ type: 'disposed', generation: port.generation + 1 })
    expect(port.terminate).not.toHaveBeenCalled()
    port.receive({ type: 'disposed', generation: port.generation })
    expect(port.terminate).toHaveBeenCalledTimes(1)

    const delayed = setup()
    delayed.instance.start()
    delayed.instance.dispose()
    vi.advanceTimersByTime(250)
    expect(delayed.port.terminate).toHaveBeenCalledTimes(1)
  })
})

function workerTest(reducedMotion = false, contextAvailable = true) {
  let now = 0
  let lost = false
  let frame: ((time: number) => void) | undefined
  const gl = { isContextLost: () => lost, drawingBufferWidth: 1280, drawingBufferHeight: 720 }
  const canvas = Object.assign(new EventTarget(), {
    getContext: vi.fn<() => typeof gl | null>(() => contextAvailable ? gl : null),
  })
  const renderer = {
    resize: vi.fn<() => boolean>(() => true),
    draw: vi.fn<(elapsed: number, exposure: number) => void>(),
    dispose: vi.fn<() => void>(),
  }
  const createRenderer = vi.fn<() => typeof renderer>(() => renderer)
  const send = vi.fn<(event: GalaxyEvent) => void>()
  const session = new GalaxyWorkerSession({
    type: 'init', generation: 1, canvas: canvas as unknown as OffscreenCanvas,
    size: { cssWidth: 1280, cssHeight: 720, devicePixelRatio: 1 },
    config: {
      seed: 1, initialTier: 'medium', maxDpr: 1.5, maxPixels: 3_000_000,
      reducedMotion, targetFps: 30, initialExposure: 1,
    },
  }, {
    now: () => now,
    schedule(callback) {
      expect(frame).toBeUndefined()
      frame = callback
      return () => { frame = undefined }
    },
    send,
    createRenderer,
  })
  session.start()
  return {
    session, canvas, renderer, createRenderer, send,
    tick(ms: number) {
      now += ms
      const next = frame
      frame = undefined
      next?.(now)
    },
    lose() {
      lost = true
      const event = new Event('webglcontextlost', { cancelable: true })
      canvas.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
    },
    restore() {
      lost = false
      canvas.dispatchEvent(new Event('webglcontextrestored'))
    },
    hasFrame: () => frame !== undefined,
  }
}

describe('galaxy worker session', () => {
  it('honors startup visibility, stale commands and the frame cap', () => {
    const { session, renderer, tick, send, hasFrame } = workerTest()
    expect(send.mock.calls.map(([event]) => event.type)).toEqual(['ready'])
    session.receive({ type: 'visibility', generation: 2, visible: true })
    expect(hasFrame()).toBe(false)
    session.receive({ type: 'visibility', generation: 1, visible: true })
    for (let frame = 0; frame < 60; frame++) tick(1000 / 60)
    expect(renderer.draw).toHaveBeenCalledTimes(30)
    expect(send.mock.calls.filter(([event]) => event.type === 'first-frame')).toHaveLength(1)
    expect(renderer.resize).toHaveBeenCalledTimes(1)
  })

  it('draws one static frame and redraws only after size or exposure changes', () => {
    const { session, renderer, tick, hasFrame } = workerTest(true)
    session.receive({ type: 'visibility', generation: 1, visible: true })
    tick(16)
    expect(renderer.draw).toHaveBeenLastCalledWith(0, 1)
    expect(hasFrame()).toBe(false)
    session.receive({ type: 'resize', generation: 1, size: { cssWidth: 390, cssHeight: 844, devicePixelRatio: 2 } })
    session.receive({ type: 'exposure', generation: 1, value: 0.6 })
    tick(16)
    expect(renderer.resize).toHaveBeenCalledTimes(2)
    expect(renderer.draw).toHaveBeenLastCalledWith(0, 0.6)
    expect(renderer.draw).toHaveBeenCalledTimes(2)
    expect(hasFrame()).toBe(false)
  })

  it('halts at zero size and preserves phase through pause and hidden time', () => {
    const { session, renderer, tick, hasFrame } = workerTest()
    session.receive({ type: 'visibility', generation: 1, visible: true })
    tick(16)
    tick(34)
    expect(renderer.draw).toHaveBeenLastCalledWith(0.034, 1)
    session.receive({ type: 'motion', generation: 1, paused: true, reducedMotion: false })
    session.receive({ type: 'visibility', generation: 1, visible: false })
    expect(hasFrame()).toBe(false)
    tick(5_000)
    session.receive({ type: 'motion', generation: 1, paused: false, reducedMotion: false })
    expect(hasFrame()).toBe(false)
    session.receive({ type: 'visibility', generation: 1, visible: true })
    tick(16)
    expect(renderer.draw).toHaveBeenLastCalledWith(0.034, 1)
    session.receive({ type: 'resize', generation: 1, size: { cssWidth: 0, cssHeight: 0, devicePixelRatio: 1 } })
    expect(hasFrame()).toBe(false)
  })

  it('rebuilds the renderer exactly once after context restoration', () => {
    const { session, renderer, tick, send, lose, restore, createRenderer, hasFrame } = workerTest()
    session.receive({ type: 'visibility', generation: 1, visible: true })
    tick(16)
    lose()
    expect(send).toHaveBeenLastCalledWith({ type: 'context-lost', generation: 1 })
    expect(hasFrame()).toBe(false)
    restore()
    expect(createRenderer).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenLastCalledWith({ type: 'context-restored', generation: 1 })
    tick(16)
    expect(send.mock.calls.filter(([event]) => event.type === 'first-frame')).toHaveLength(2)
    lose()
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'error', recoverable: false }))
    restore()
    expect(createRenderer).toHaveBeenCalledTimes(2)
    expect(renderer.dispose).toHaveBeenCalledTimes(2)
    expect(hasFrame()).toBe(false)
  })

  it('reports unsupported WebGL2 and acknowledges disposal after cancelling animation', () => {
    const unsupported = workerTest(false, false)
    expect(unsupported.send).toHaveBeenCalledWith(expect.objectContaining({ type: 'error', recoverable: false }))
    expect(unsupported.hasFrame()).toBe(false)
    const supported = workerTest()
    supported.session.receive({ type: 'visibility', generation: 1, visible: true })
    supported.session.receive({ type: 'dispose', generation: 1 })
    expect(supported.hasFrame()).toBe(false)
    expect(supported.renderer.dispose).toHaveBeenCalledTimes(1)
    expect(supported.send).toHaveBeenLastCalledWith({ type: 'disposed', generation: 1 })
  })
})

it('rejects invalid protocol payloads at either boundary', () => {
  const size = { cssWidth: 1280, cssHeight: 720, devicePixelRatio: 1 }
  expect(isGalaxyCommand({ type: 'resize', generation: 2, size })).toBe(true)
  expect(isGalaxyCommand({ type: 'resize', generation: 2, size: { ...size, cssWidth: Infinity } })).toBe(false)
  expect(isGalaxyCommand({ type: 'motion', generation: 2, paused: true })).toBe(false)
  expect(isGalaxyCommand({ type: 'exposure', generation: 2, value: 1.5 })).toBe(false)
  expect(isGalaxyEvent({ type: 'first-frame', generation: 2 })).toBe(true)
  expect(isGalaxyEvent({ type: 'ready', generation: 2, tier: 'unknown' })).toBe(false)
  expect(isGalaxyEvent({ type: 'first-frame', generation: 0 })).toBe(false)
})

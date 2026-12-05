import { describe, expect, it, vi } from 'vitest'
import { galaxySeed } from '../../src/background/renderer/particles'
import { galaxyBudgets } from '../../src/background/renderer/quality'
import { GalaxyRenderer } from '../../src/background/renderer/webgl'

function mockWebGl() {
  const maxViewportDims = 0x0d3a
  const maxRenderbufferSize = 0x84e8
  const canvas = { width: 0, height: 0 }
  const api = {
    canvas,
    get drawingBufferWidth() {
      return canvas.width
    },
    get drawingBufferHeight() {
      return canvas.height
    },
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    MAX_VIEWPORT_DIMS: maxViewportDims,
    MAX_RENDERBUFFER_SIZE: maxRenderbufferSize,
    ALIASED_POINT_SIZE_RANGE: 0x846d,
    ARRAY_BUFFER: 0x8892,
    STATIC_DRAW: 0x88e4,
    FLOAT: 0x1406,
    DEPTH_TEST: 0x0b71,
    DITHER: 0x0bd0,
    BLEND: 0x0be2,
    ONE: 1,
    COLOR_BUFFER_BIT: 0x4000,
    POINTS: 0,
    NO_ERROR: 0,
    createShader: vi.fn<() => object>(() => ({})),
    shaderSource: vi.fn<WebGL2RenderingContext['shaderSource']>(),
    compileShader: vi.fn<WebGL2RenderingContext['compileShader']>(),
    getShaderParameter: vi.fn<() => boolean>(() => true),
    getShaderInfoLog: vi.fn<() => string>(() => 'driver example'),
    createProgram: vi.fn<() => object>(() => ({})),
    attachShader: vi.fn<WebGL2RenderingContext['attachShader']>(),
    detachShader: vi.fn<WebGL2RenderingContext['detachShader']>(),
    linkProgram: vi.fn<WebGL2RenderingContext['linkProgram']>(),
    getProgramParameter: vi.fn<() => boolean>(() => true),
    getProgramInfoLog: vi.fn<() => string>(() => 'link example'),
    getUniformLocation: vi.fn<(_program: WebGLProgram, name: string) => object>((_program, name) => ({ name })),
    getParameter: vi.fn<(name: number) => Float32Array | Int32Array | number>((name: number) => {
      if (name === maxViewportDims) return new Int32Array([4096, 4096])
      if (name === maxRenderbufferSize) return 4096
      return new Float32Array([1, 16])
    }),
    createVertexArray: vi.fn<() => object>(() => ({})),
    createBuffer: vi.fn<() => object>(() => ({})),
    bindVertexArray: vi.fn<WebGL2RenderingContext['bindVertexArray']>(),
    bindBuffer: vi.fn<WebGL2RenderingContext['bindBuffer']>(),
    bufferData: vi.fn<WebGL2RenderingContext['bufferData']>(),
    vertexAttribPointer: vi.fn<WebGL2RenderingContext['vertexAttribPointer']>(),
    enableVertexAttribArray: vi.fn<WebGL2RenderingContext['enableVertexAttribArray']>(),
    disable: vi.fn<WebGL2RenderingContext['disable']>(),
    enable: vi.fn<WebGL2RenderingContext['enable']>(),
    blendFunc: vi.fn<WebGL2RenderingContext['blendFunc']>(),
    clearColor: vi.fn<WebGL2RenderingContext['clearColor']>(),
    useProgram: vi.fn<WebGL2RenderingContext['useProgram']>(),
    clear: vi.fn<WebGL2RenderingContext['clear']>(),
    uniform1f: vi.fn<WebGL2RenderingContext['uniform1f']>(),
    uniformMatrix4fv: vi.fn<WebGL2RenderingContext['uniformMatrix4fv']>(),
    drawArrays: vi.fn<WebGL2RenderingContext['drawArrays']>(),
    viewport: vi.fn<WebGL2RenderingContext['viewport']>(),
    isContextLost: vi.fn<() => boolean>(() => false),
    getError: vi.fn<() => number>(() => 0),
    deleteShader: vi.fn<WebGL2RenderingContext['deleteShader']>(),
    deleteProgram: vi.fn<WebGL2RenderingContext['deleteProgram']>(),
    deleteVertexArray: vi.fn<WebGL2RenderingContext['deleteVertexArray']>(),
    deleteBuffer: vi.fn<WebGL2RenderingContext['deleteBuffer']>(),
  }
  return { api, gl: api as unknown as WebGL2RenderingContext }
}

describe('galaxy WebGL resources', () => {
  it('uploads particles once, draws the active tier prefix, and releases resources once', () => {
    const { api, gl } = mockWebGl()
    const renderer = new GalaxyRenderer(gl, galaxySeed)
    const size = { cssWidth: 390, cssHeight: 844, devicePixelRatio: 2 }

    renderer.draw(0, 1)
    expect(api.drawArrays).not.toHaveBeenCalled()

    expect(renderer.resize(size, 'low')).toBe(true)
    expect(api.viewport).toHaveBeenLastCalledWith(0, 0, 390, 844)
    renderer.draw(0, 1)
    expect(api.drawArrays).toHaveBeenLastCalledWith(api.POINTS, 0, galaxyBudgets.low.particles)

    expect(renderer.resize(size, 'high')).toBe(true)
    renderer.draw(1, 0.6)
    expect(api.uniform1f).toHaveBeenCalledWith({ name: 'timeSeconds' }, 4)
    expect(api.drawArrays).toHaveBeenLastCalledWith(api.POINTS, 0, galaxyBudgets.high.particles)
    expect(api.bufferData).toHaveBeenCalledTimes(1)

    expect(renderer.resize({ ...size, cssWidth: 0 }, 'high')).toBe(false)
    renderer.draw(1, 0.6)
    expect(api.drawArrays).toHaveBeenCalledTimes(2)

    renderer.dispose()
    renderer.dispose()
    expect(api.deleteVertexArray).toHaveBeenCalledTimes(1)
    expect(api.deleteBuffer).toHaveBeenCalledTimes(1)
    expect(api.deleteProgram).toHaveBeenCalledTimes(1)
  })

  it('releases the allocated shaders on a compilation failure', () => {
    const { api, gl } = mockWebGl()
    api.getShaderParameter.mockReturnValueOnce(true).mockReturnValueOnce(false)

    expect(() => new GalaxyRenderer(gl, galaxySeed)).toThrow('driver example')
    expect(api.deleteShader).toHaveBeenCalledTimes(2)
    expect(api.createProgram).not.toHaveBeenCalled()
  })

  it('releases the program and shaders on a link failure', () => {
    const { api, gl } = mockWebGl()
    api.getProgramParameter.mockReturnValue(false)

    expect(() => new GalaxyRenderer(gl, galaxySeed)).toThrow('link example')
    expect(api.deleteShader).toHaveBeenCalledTimes(2)
    expect(api.deleteProgram).toHaveBeenCalledTimes(1)
    expect(api.createBuffer).not.toHaveBeenCalled()
  })
})

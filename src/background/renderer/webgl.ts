import type { GalaxySize, GalaxyTier } from '../protocol'
import fragmentSource from '../shaders/stars.frag.glsl?raw'
import vertexSource from '../shaders/stars.vert.glsl?raw'
import { generateParticles, particleStride } from './particles'
import { writeViewProjection, type GalaxyComposition } from './projection'
import { framebufferSize, galaxyBudgets, type FramebufferCaps } from './quality'

const particleOrbitSpeedMultiplier = 4

function compileShader(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Unable to allocate a galaxy shader.')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader

  const details = gl.getShaderInfoLog(shader)
  gl.deleteShader(shader)
  throw new Error(`Galaxy shader compilation failed: ${details || 'no driver log'}`)
}

function createProgram(gl: WebGL2RenderingContext) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource)
  let fragment: WebGLShader | undefined
  let program: WebGLProgram | null = null
  try {
    fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource)
    program = gl.createProgram()
    if (!program) throw new Error('Unable to allocate the galaxy program.')
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(
        `Galaxy program link failed: ${gl.getProgramInfoLog(program) || 'no driver log'}`,
      )
    }
    gl.detachShader(program, vertex)
    gl.detachShader(program, fragment)
    return program
  } catch (error) {
    if (program) gl.deleteProgram(program)
    throw error
  } finally {
    gl.deleteShader(vertex)
    if (fragment) gl.deleteShader(fragment)
  }
}

function requireUniform(gl: WebGL2RenderingContext, program: WebGLProgram, name: string) {
  const location = gl.getUniformLocation(program, name)
  if (location === null) throw new Error(`Galaxy shader is missing the ${name} uniform.`)
  return location
}

export class GalaxyRenderer {
  private readonly program: WebGLProgram
  private readonly vertices: WebGLVertexArrayObject
  private readonly buffer: WebGLBuffer
  private readonly uniforms: Record<
    'viewProjection' | 'timeSeconds' | 'pointScale' | 'exposure',
    WebGLUniformLocation
  >
  private readonly limits: { width: number; height: number }
  private readonly projection = new Float32Array(16)
  private display: { size: GalaxySize; tier: GalaxyTier; pointScale: number } | undefined
  private disposed = false
  private firstDraw = true

  constructor(
    private readonly gl: WebGL2RenderingContext,
    seed: number,
    private readonly composition: GalaxyComposition = 'viewport',
  ) {
    const program = createProgram(gl)
    const vertices = gl.createVertexArray()
    const buffer = gl.createBuffer()
    try {
      if (!vertices || !buffer) throw new Error('Unable to allocate the galaxy particle buffer.')
      this.program = program
      this.vertices = vertices
      this.buffer = buffer
      this.uniforms = {
        viewProjection: requireUniform(gl, program, 'viewProjection'),
        timeSeconds: requireUniform(gl, program, 'timeSeconds'),
        pointScale: requireUniform(gl, program, 'pointScale'),
        exposure: requireUniform(gl, program, 'exposure'),
      }
      const pointSize = requireUniform(gl, program, 'maxPointSize')
      const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array
      const renderbuffer = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number
      this.limits = {
        width: Math.min(viewport[0] ?? 0, renderbuffer),
        height: Math.min(viewport[1] ?? 0, renderbuffer),
      }
      const pointSizeRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array
      if (!(this.limits.width > 0) || !(this.limits.height > 0)) {
        throw new Error('WebGL2 does not report a usable viewport for the galaxy.')
      }

      gl.bindVertexArray(vertices)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, generateParticles(seed), gl.STATIC_DRAW)
      const stride = particleStride * Float32Array.BYTES_PER_ELEMENT
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0)
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 4 * Float32Array.BYTES_PER_ELEMENT)
      gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 8 * Float32Array.BYTES_PER_ELEMENT)
      gl.enableVertexAttribArray(0)
      gl.enableVertexAttribArray(1)
      gl.enableVertexAttribArray(2)
      gl.bindVertexArray(null)
      gl.bindBuffer(gl.ARRAY_BUFFER, null)

      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.DITHER)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.clearColor(12 / 255, 14 / 255, 18 / 255, 1)
      gl.useProgram(program)
      gl.uniform1f(pointSize, Math.max(1, Math.min(5, pointSizeRange[1] ?? 1)))
      this.checkError('initialization')
    } catch (error) {
      gl.deleteBuffer(buffer)
      gl.deleteVertexArray(vertices)
      gl.deleteProgram(program)
      throw error
    }
  }

  resize(size: GalaxySize, tier: GalaxyTier, caps?: FramebufferCaps) {
    const { gl } = this
    const target = framebufferSize(size, tier, this.limits, caps)
    this.display = undefined
    if (!target || this.disposed || gl.isContextLost()) return false

    if (gl.canvas.width !== target.width || gl.canvas.height !== target.height) {
      if (gl.canvas.width !== target.width) gl.canvas.width = target.width
      if (gl.canvas.height !== target.height) gl.canvas.height = target.height
      this.firstDraw = true
    }
    const width = gl.drawingBufferWidth
    const height = gl.drawingBufferHeight
    if (width < 1 || height < 1) return false

    gl.viewport(0, 0, width, height)
    this.display = {
      size,
      tier,
      pointScale: Math.min(width / size.cssWidth, height / size.cssHeight),
    }
    return true
  }

  draw(elapsedSeconds: number, exposure: number) {
    const { gl, display } = this
    if (!display || this.disposed) return

    const { size, pointScale, tier } = display
    const count = galaxyBudgets[tier].particles
    const tierExposure = (galaxyBudgets.high.particles / count) ** 0.24
    writeViewProjection(
      this.projection,
      size.cssWidth,
      size.cssHeight,
      elapsedSeconds,
      this.composition,
    )
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(this.program)
    gl.bindVertexArray(this.vertices)
    gl.uniformMatrix4fv(this.uniforms.viewProjection, false, this.projection)
    gl.uniform1f(this.uniforms.timeSeconds, elapsedSeconds * particleOrbitSpeedMultiplier)
    gl.uniform1f(this.uniforms.pointScale, pointScale)
    gl.uniform1f(this.uniforms.exposure, Math.max(0, Math.min(1, exposure)) * tierExposure)
    gl.drawArrays(gl.POINTS, 0, count)
    if (this.firstDraw) {
      this.checkError('first draw')
      this.firstDraw = false
    }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.display = undefined
    const { gl } = this
    gl.useProgram(null)
    gl.bindVertexArray(null)
    gl.deleteVertexArray(this.vertices)
    gl.deleteBuffer(this.buffer)
    gl.deleteProgram(this.program)
  }

  private checkError(stage: string) {
    const error = this.gl.getError()
    if (error !== this.gl.NO_ERROR)
      throw new Error(`Galaxy ${stage} failed (WebGL error ${error}).`)
  }
}

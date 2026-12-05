import { open, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { imageSize } from 'image-size'
import mediaInfoFactory from 'mediainfo.js'
import { SaxesParser } from 'saxes'
import type { Registry } from '../../src/domain/content/schema'
import { approvedSegment, displayPath, errorMessage, inspectPath, listDirectory } from './files'

type AssetRecord = Registry['assets'][number]
const imageMimes = new Map([
  ['png', 'image/png'], ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'], ['webp', 'image/webp'],
  ['avif', 'image/avif'], ['gif', 'image/gif'], ['svg', 'image/svg+xml'],
])
const videoMimes = new Map([['mp4', 'video/mp4'], ['webm', 'video/webm']])
const allowedSvgElements = new Set([
  'svg', 'g', 'title', 'desc', 'defs', 'symbol', 'path', 'rect', 'circle', 'ellipse', 'line',
  'polyline', 'polygon', 'text', 'tspan', 'linearGradient', 'radialGradient', 'stop', 'clipPath',
  'mask', 'use', 'pattern', 'marker',
])
const allowedSvgAttributes = new Set([
  'xmlns', 'xmlns:xlink', 'viewBox', 'width', 'height', 'x', 'y', 'x1', 'x2', 'y1', 'y2',
  'cx', 'cy', 'r', 'rx', 'ry', 'd', 'points', 'id', 'class', 'role', 'aria-hidden', 'aria-label',
  'aria-labelledby', 'aria-describedby', 'preserveAspectRatio', 'transform', 'fill', 'fill-rule',
  'fill-opacity', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray',
  'stroke-dashoffset', 'stroke-opacity', 'opacity', 'vector-effect', 'stroke-miterlimit',
  'clip-path', 'clip-rule', 'clipPathUnits', 'mask', 'maskUnits', 'maskContentUnits',
  'gradientUnits', 'gradientTransform', 'offset', 'stop-color', 'stop-opacity', 'spreadMethod',
  'text-anchor', 'dominant-baseline', 'font-size', 'font-family', 'font-weight', 'dx', 'dy',
  'textLength', 'lengthAdjust', 'href', 'xlink:href', 'patternUnits', 'patternContentUnits',
  'patternTransform', 'marker-start', 'marker-mid', 'marker-end', 'markerWidth', 'markerHeight',
  'markerUnits', 'orient', 'refX', 'refY',
])
const internalSvgLink = /^#[A-Za-z0-9_.:-]+$/
const internalSvgPaint = /^url\(#[A-Za-z0-9_.:-]+\)$/
const svgNamespace = 'http://www.w3.org/2000/svg'
const xlinkNamespace = 'http://www.w3.org/1999/xlink'

function requireInertSvg(source: string) {
  const parser = new SaxesParser({ xmlns: true })
  let first = true
  parser.on('doctype', () => { throw new Error('SVG document types are unsupported') })
  parser.on('processinginstruction', () => { throw new Error('SVG processing instructions are unsupported') })
  parser.on('opentag', (tag) => {
    if (tag.uri !== svgNamespace || (first && tag.local !== 'svg') || !allowedSvgElements.has(tag.local)) {
      throw new Error(`Unsupported SVG element: ${tag.name}`)
    }
    first = false
    for (const attr of Object.values(tag.attributes)) {
      if (!allowedSvgAttributes.has(attr.name)) throw new Error(`Unsupported SVG attribute: ${attr.name}`)
      if (attr.name === 'xmlns' && attr.value === svgNamespace) continue
      if (attr.name === 'xmlns:xlink' && attr.value === xlinkNamespace) continue
      if (attr.name === 'href' || attr.name === 'xlink:href') {
        if (!internalSvgLink.test(attr.value)) throw new Error('SVG references must stay inside the document')
        continue
      }
      if (/url\s*\(/i.test(attr.value) && !internalSvgPaint.test(attr.value.trim())) {
        throw new Error('SVG paint references must stay inside the document')
      }
      if (/(?:https?:|data:|javascript:|\/\/|\\)/i.test(attr.value)) {
        throw new Error('SVG attribute contains an external or unsafe reference')
      }
    }
  })
  parser.write(source).close()
}

function validDimensions(width: number | undefined, height: number | undefined): width is number {
  return width !== undefined && height !== undefined &&
    Number.isSafeInteger(width) && Number.isSafeInteger(height) && width > 0 && height > 0
}

async function inspectImage(file: string, extension: string, mime: string) {
  const bytes = await readFile(file)
  if (extension === 'svg') requireInertSvg(bytes.toString('utf8'))
  const dimensions = imageSize(bytes)
  const expectedType = extension === 'jpeg' ? 'jpg' : extension
  const { width, height, type, orientation } = dimensions
  if (type !== expectedType || !validDimensions(width, height) || height === undefined) {
    throw new Error(`Expected ${mime} content with positive image dimensions`)
  }
  return orientation !== undefined && orientation >= 5 && orientation <= 8
    ? { width: height, height: width }
    : { width, height }
}

async function inspectVideo(file: string, extension: string, size: number) {
  const handle = await open(file, 'r')
  try {
    const engine = await mediaInfoFactory({ format: 'object' })
    try {
      const result = await engine.analyzeData(size, async (length, offset) => {
        const buffer = Buffer.alloc(length)
        const { bytesRead } = await handle.read(buffer, 0, length, offset)
        return buffer.subarray(0, bytesRead)
      })
      const format = result.media?.track.find((track) => track['@type'] === 'General')?.Format
      const video = result.media?.track.find((track) => track['@type'] === 'Video')
      const width = Number(video?.Width)
      const height = Number(video?.Height)
      if ((extension === 'mp4' ? format !== 'MPEG-4' : format !== 'WebM') || !validDimensions(width, height)) {
        throw new Error(`Expected ${extension} video with positive frame dimensions`)
      }
      const duration = Number(video?.Duration)
      const rotation = Number(video?.Rotation)
      const dimensions = rotation === 90 || rotation === -90 || rotation === 270
        ? { width: height, height: width }
        : { width, height }
      return { ...dimensions, ...(duration > 0 && Number.isFinite(duration) ? { durationSeconds: duration } : {}) }
    } finally {
      engine.close()
    }
  } finally {
    await handle.close()
  }
}

async function inspectAsset(file: string, id: string): Promise<AssetRecord> {
  const extension = path.extname(id).slice(1).toLowerCase()
  const { size: bytes } = await stat(file)
  const common = { id, path: `media/${id}`, bytes }
  const imageMime = imageMimes.get(extension)
  if (imageMime) return { ...common, kind: 'image', mime: imageMime, ...await inspectImage(file, extension, imageMime) }
  const videoMime = videoMimes.get(extension)
  if (videoMime) return { ...common, kind: 'video', mime: videoMime, ...await inspectVideo(file, extension, bytes) }

  if (extension === 'pdf' || extension === 'vtt' || extension === 'zip') {
    const handle = await open(file, 'r')
    try {
      const header = Buffer.alloc(32)
      await handle.read(header, 0, header.length, 0)
      const text = header.toString('utf8')
      if (extension === 'pdf' && /^%PDF-(?:1\.[0-7]|2\.0)(?:\r|\n|\s)/.test(text)) {
        return { ...common, kind: 'pdf', mime: 'application/pdf' }
      }
      if (extension === 'vtt' && /^\uFEFF?WEBVTT(?:[\t ]|\r?\n)/.test(text)) {
        return { ...common, kind: 'captions', mime: 'text/vtt' }
      }
      const signature = header.subarray(0, 4).toString('hex')
      if (extension === 'zip' && (signature === '504b0304' || signature === '504b0506')) {
        return { ...common, kind: 'download', mime: 'application/zip' }
      }
      throw new Error(`File signature does not match .${extension}`)
    } finally {
      await handle.close()
    }
  }
  throw new Error(`Unsupported public media extension: ${extension || '(none)'}`)
}

export async function collectMedia(checkout: string, mediaRoot: string) {
  const assets: AssetRecord[] = []
  const issues: string[] = []
  const seen = new Set<string>()
  async function visit(directory: string) {
    for (const entry of await listDirectory(checkout, directory)) {
      const file = path.join(directory, entry.name)
      try {
        if (!approvedSegment(entry.name)) throw new Error('Unsupported public path segment')
        const id = displayPath(mediaRoot, file)
        if (seen.has(id.toLowerCase())) throw new Error('Duplicate case-insensitive public path')
        seen.add(id.toLowerCase())
        if (entry.isDirectory()) {
          await visit(file)
        } else {
          await inspectPath(checkout, file, 'file')
          assets.push(await inspectAsset(file, id))
        }
      } catch (error) {
        issues.push(`${displayPath(checkout, file)}: ${errorMessage(error)}`)
      }
    }
  }
  await visit(mediaRoot)
  return { assets, issues }
}

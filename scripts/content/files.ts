import { lstat, readFile, readdir } from 'node:fs/promises'
import path from 'node:path'

const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const segmentPattern = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const excludedSourceNames = new Set(['draft', 'drafts', 'backup', 'backups', 'fixture', 'fixtures'])

export type ContentProfile = 'production' | 'fixture'

export function contentPaths(root: string, profile: ContentProfile) {
  const fixtures = path.join(root, 'tests', 'fixtures', 'content')
  return {
    source: profile === 'fixture' ? fixtures : path.join(root, 'src', 'content'),
    media: path.join(profile === 'fixture' ? fixtures : root, 'public', 'media'),
    output: path.join(root, 'src', 'generated', profile),
  }
}

export function codePointOrder(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0
}

export function displayPath(root: string, file: string) {
  return path.relative(root, file).split(path.sep).join('/')
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

export function isMissing(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}

export function sourceId(value: string) {
  return value.length <= 80 && idPattern.test(value)
}

export function excludedSourceName(value: string) {
  return value.startsWith('.') || excludedSourceNames.has(value.toLowerCase())
}

export function approvedSegment(value: string) {
  return segmentPattern.test(value) && !value.endsWith('.') && !excludedSourceNames.has(value.toLowerCase())
}

function approvedRelative(value: string) {
  return value.split('/').every(approvedSegment)
}

// Test every ancestor below the trusted checkout. Checking only the file misses
// directory junctions and symlinks in a supported source location.
export async function inspectPath(root: string, file: string, kind: 'directory' | 'file') {
  const relative = path.relative(root, file)
  if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw new Error('Path must remain within the checkout')
  }

  let current = root
  const parts = relative ? relative.split(path.sep) : []
  const rootStat = await lstat(root)
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error('Expected a real checkout directory')
  }

  for (const [index, segment] of parts.entries()) {
    current = path.join(current, segment)
    const stat = await lstat(current)
    if (stat.isSymbolicLink()) throw new Error(`Symbolic links are unsupported: ${displayPath(root, current)}`)
    const expected = index === parts.length - 1 ? kind : 'directory'
    if (expected === 'directory' ? !stat.isDirectory() : !stat.isFile()) {
      throw new Error(`Expected a ${expected}: ${displayPath(root, current)}`)
    }
  }

  if (!parts.length && kind !== 'directory') throw new Error('Expected a file')
}

export async function listDirectory(root: string, directory: string) {
  try {
    await inspectPath(root, directory, 'directory')
  } catch (error) {
    if (isMissing(error)) return []
    throw error
  }
  return (await readdir(directory, { withFileTypes: true })).sort((a, b) => codePointOrder(a.name, b.name))
}

export async function readSource(root: string, file: string) {
  try {
    await inspectPath(root, file, 'file')
    return await readFile(file, 'utf8')
  } catch (error) {
    const source = displayPath(root, file)
    throw new Error(`${source}: ${isMissing(error) ? 'Required source file is missing' : errorMessage(error)}`)
  }
}

export async function readProjectText(root: string, directory: string, relative: string) {
  if (!approvedRelative(relative)) throw new Error(`Invalid project-relative path: ${relative}`)
  return readSource(root, path.join(directory, ...relative.split('/')))
}

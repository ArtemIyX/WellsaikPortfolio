import path from 'node:path'
import { registrySchema, type Registry } from '../../src/domain/content/schema'
import { validateRelationships } from '../../src/domain/content/relationships'
import { collectMedia } from './media'
import { requirePortfolioCopy } from './markdown'
import {
  type ContentProfile, contentPaths, displayPath, errorMessage, excludedSourceName, listDirectory, readSource, sourceId,
} from './files'

const requiredDocuments = ['site', 'profile', 'contacts', 'links', 'categories', 'technologies'] as const
const collections = ['projects', 'studios', 'roles'] as const
type FieldPath = readonly PropertyKey[]
type SourceMap = Map<string, string>

export class ContentErrors extends Error {
  constructor(public readonly issues: readonly string[]) {
    super(issues.join('\n'))
  }
}

function issueLabel(files: SourceMap, segments: FieldPath) {
  const [key, index, ...fields] = segments
  if (typeof key !== 'string') return segments.map(String).join('.')
  const collectionSource = files.get(key + '.' + String(index))
  const source = collectionSource ?? files.get(key) ?? key
  const rest = collectionSource ? fields : segments.slice(1)
  return [source, rest.map(String).join('.')].filter(Boolean).join(':')
}

function lintCopy(value: unknown, segments: PropertyKey[], files: SourceMap, issues: string[]) {
  if (typeof value === 'string') {
    try {
      requirePortfolioCopy(value)
    } catch (error) {
      issues.push(`${issueLabel(files, segments)}: ${errorMessage(error)}`)
    }
    return
  }
  if (value !== null && typeof value === 'object') {
    Object.entries(value).forEach(([key, child]) => lintCopy(child, [...segments, key], files, issues))
  }
}

async function parseSource(checkout: string, file: string): Promise<unknown> {
  const text = await readSource(checkout, file)
  try {
    const value: unknown = JSON.parse(text)
    return value
  } catch {
    throw new Error(`${displayPath(checkout, file)}: Invalid JSON`)
  }
}

export async function collectRegistry(checkout: string, profile: ContentProfile) {
  const paths = contentPaths(checkout, profile)
  const files: SourceMap = new Map()
  const issues: string[] = []
  const warnings: string[] = []
  const authoredIds = new Map<string, string>()
  const unreadable = new Set<string>()
  const raw: Record<string, unknown> = { schemaVersion: 1 }

  async function load(key: string, file: string) {
    files.set(key, displayPath(checkout, file))
    try {
      return await parseSource(checkout, file)
    } catch (error) {
      unreadable.add(key)
      issues.push(errorMessage(error))
      return undefined
    }
  }

  for (const document of requiredDocuments) {
    raw[document] = await load(document, path.join(paths.source, document + '.json'))
  }
  for (const collection of collections) {
    const entries: unknown[] = []
    const directory = path.join(paths.source, collection)
    for (const entry of await listDirectory(checkout, directory)) {
      const isProject = collection === 'projects'
      if (!isProject && !/\.json$/i.test(entry.name)) continue
      const id = isProject ? entry.name : entry.name.slice(0, -5)
      if (excludedSourceName(id)) continue
      const location = path.join(directory, entry.name)
      if (entry.isSymbolicLink()) {
        issues.push(`${displayPath(checkout, location)}: Symbolic links are unsupported`)
        continue
      }
      if (isProject ? !entry.isDirectory() : !entry.isFile()) continue
      if (!sourceId(id) || (!isProject && !entry.name.endsWith('.json'))) {
        issues.push(`${displayPath(checkout, location)}: Use a lowercase, hyphen-separated source ID and extension`)
        continue
      }
      const file = isProject ? path.join(location, 'project.json') : location
      const key = collection + '.' + entries.length
      authoredIds.set(key, id)
      entries.push(await load(key, file))
    }
    raw[collection] = entries
  }

  const media = await collectMedia(checkout, paths.media)
  raw.assets = media.assets
  issues.push(...media.issues)

  const result = registrySchema.safeParse(raw)
  if (!result.success) {
    for (const issue of result.error.issues) {
      if (!unreadable.has(issue.path.map(String).join('.'))) {
        issues.push(`${issueLabel(files, issue.path)}: ${issue.message}`)
      }
    }
    throw new ContentErrors(issues)
  }

  const registry: Registry = result.data
  for (const collection of collections) {
    registry[collection].forEach((value, index) => {
      const key = collection + '.' + index
      const expected = authoredIds.get(key)
      if (value.id !== expected) issues.push(`${files.get(key)}:id: Must match source ID "${expected}"`)
    })
  }
  for (const issue of validateRelationships(registry)) {
    const message = `${issueLabel(files, issue.path)}: ${issue.message}`
    if (issue.severity === 'warning') warnings.push(message)
    else issues.push(message)
  }
  for (const document of requiredDocuments) lintCopy(registry[document], [document], files, issues)
  for (const collection of collections) {
    registry[collection].forEach((value, index) => lintCopy(value, [collection, index], files, issues))
  }
  if (profile === 'production' && /(?:^|\.)(?:example\.(?:com|org|net)|invalid|localhost)$/i.test(new URL(registry.site.publicOrigin).hostname)) {
    issues.push('src/content/site.json:publicOrigin: Production requires the actual HTTPS site origin')
  }
  if (issues.length) throw new ContentErrors(issues)
  return { registry, paths, warnings }
}

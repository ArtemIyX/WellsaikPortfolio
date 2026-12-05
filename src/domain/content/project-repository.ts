import type { Component } from 'vue'
import { projectLoaders } from '@content/project-loaders'
import { markdownLoaders } from '@content/markdown-loaders'
import { presentationLoaders } from '@content/presentation-loaders'
import {
  projectResources,
  type LoadedProject,
  type MarkdownDocument,
  type ProjectDocuments,
} from './document-types'
import type { Project } from './schema'

type LoaderMap = Readonly<Record<string, () => Promise<unknown>>>

interface Loaders {
  projects: LoaderMap
  documents: LoaderMap
  presentations: LoaderMap
}

export interface ProjectRepository {
  load(id: string): Promise<LoadedProject>
  loadPresentation(key: string): Promise<Component>
}

// Expire the cached attempt before the custom renderer's safety timer.
export const projectResourceTimeoutMs = 8_000

const emptyDocuments: ProjectDocuments = Object.freeze({
  markdown: Object.freeze({}),
  snippets: Object.freeze({}),
})

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function registeredLoader(map: LoaderMap, key: string) {
  const loader = Object.hasOwn(map, key) ? map[key] : undefined
  if (!loader) throw new Error('No registered loader for ' + key)
  return loader
}

function fetchOnce<T>(cache: Map<string, Promise<T>>, key: string, fetch: () => Promise<T>) {
  const existing = cache.get(key)
  if (existing) return existing
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('Timed out loading ' + key)),
      projectResourceTimeoutMs,
    )
  })
  const request = Promise.race([fetch(), deadline])
    .finally(() => clearTimeout(timer))
    .catch((error: unknown) => {
      cache.delete(key)
      throw error
    })
  cache.set(key, request)
  return request
}

function isHeading(value: unknown): value is MarkdownDocument['headings'][number] {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.label === 'string' &&
    typeof value.level === 'number' &&
    Number.isInteger(value.level) &&
    value.level >= 2 &&
    value.level <= 6
  )
}

function isMarkdown(value: unknown): value is MarkdownDocument {
  return (
    isRecord(value) &&
    typeof value.html === 'string' &&
    Array.isArray(value.headings) &&
    value.headings.every(isHeading)
  )
}

function compiledDocuments(
  raw: unknown,
  resources: ReturnType<typeof projectResources>,
): ProjectDocuments {
  if (!isRecord(raw) || !isRecord(raw.markdown) || !isRecord(raw.snippets)) {
    throw new Error('Invalid compiled project documents')
  }
  const markdownSource = raw.markdown
  const snippetSource = raw.snippets
  const markdown = Object.fromEntries(
    [...resources.markdown].map((path) => {
      const value = Object.hasOwn(markdownSource, path) ? markdownSource[path] : undefined
      if (!isMarkdown(value)) throw new Error('Invalid compiled Markdown for ' + path)
      return [path, value]
    }),
  )
  const snippets = Object.fromEntries(
    [...resources.snippets].map((path) => {
      const value = Object.hasOwn(snippetSource, path) ? snippetSource[path] : undefined
      if (typeof value !== 'string') throw new Error('Invalid compiled snippet for ' + path)
      return [path, value]
    }),
  )
  return Object.freeze({ markdown: Object.freeze(markdown), snippets: Object.freeze(snippets) })
}

function isComponent(value: unknown): value is Component {
  return (
    typeof value === 'function' ||
    (isRecord(value) && (typeof value.render === 'function' || typeof value.setup === 'function'))
  )
}

export function createProjectRepository(loaders: Loaders): ProjectRepository {
  const projects = new Map<string, Promise<Readonly<Project>>>()
  const documents = new Map<string, Promise<ProjectDocuments>>()
  const presentations = new Map<string, Promise<Component>>()

  function loadProject(id: string) {
    return fetchOnce(projects, id, async () => {
      const loader = registeredLoader(loaders.projects, id)
      const [raw, { projectSchema }] = await Promise.all([loader(), import('./schema')])
      const result = projectSchema.safeParse(raw)
      if (!result.success || result.data.id !== id) {
        throw new Error('Invalid generated detail for ' + id)
      }
      return Object.freeze(result.data)
    })
  }

  function loadDocuments(project: Readonly<Project>) {
    return fetchOnce(documents, project.id, async () => {
      const resources = projectResources(project)
      if (!resources.markdown.size && !resources.snippets.size) return emptyDocuments
      const loader = registeredLoader(loaders.documents, project.id)
      return compiledDocuments(await loader(), resources)
    })
  }

  function loadPresentation(key: string) {
    return fetchOnce(presentations, key, async () => {
      const loader = registeredLoader(loaders.presentations, key)
      const module = await loader()
      if (
        !isRecord(module) ||
        !Object.hasOwn(module, 'default') ||
        !isComponent(module.default)
      ) {
        throw new Error('Invalid custom presentation for ' + key)
      }
      return module.default
    })
  }

  return {
    async load(id) {
      const project = await loadProject(id)
      if (project.detailLayout === 'technical' && project.presentation.kind === 'custom') {
        return {
          project,
          documents: emptyDocuments,
          presentation: await loadPresentation(project.presentation.key),
        }
      }
      return { project, documents: await loadDocuments(project) }
    },
    loadPresentation,
  }
}

export const projectRepository = createProjectRepository({
  projects: projectLoaders,
  documents: markdownLoaders,
  presentations: presentationLoaders,
})

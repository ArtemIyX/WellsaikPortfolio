import { effectScope, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import type { LoadedProject } from '../../src/domain/content/document-types'
import {
  createProjectRepository,
  projectRepository,
  projectResourceTimeoutMs,
} from '../../src/domain/content/project-repository'
import {
  getProjectContext,
  getProjectSummary,
  getRelatedProjects,
  getStudioForRole,
} from '../../src/domain/content/selectors'
import type { Project } from '../../src/domain/content/schema'
import { useProjectDetail } from '../../src/views/useProjectDetail'

const project: Project = {
  schemaVersion: 1,
  id: 'toolkit',
  title: 'Toolkit fixture',
  summary: 'A project used by the repository tests.',
  kind: 'library',
  disclosure: 'public',
  categoryIds: ['tools'],
  technologyIds: [],
  presentation: { kind: 'default' },
}

function loadedProject(project: Project): LoadedProject {
  return { project, documents: { markdown: {}, snippets: {} } }
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {}
  let reject: (error: Error) => void = () => {}
  const promise = new Promise<T>((success, failure) => {
    resolve = success
    reject = failure
  })
  return { promise, resolve, reject }
}

describe('project repository', () => {
  it('deduplicates in-flight generated details and retains successful data', async () => {
    const pending = deferred<Project>()
    const loadProject = vi.fn<() => Promise<Project>>(() => pending.promise)
    const repository = createProjectRepository({
      projects: { toolkit: loadProject },
      documents: {},
      presentations: {},
    })

    const first = repository.load('toolkit')
    const second = repository.load('toolkit')
    expect(loadProject).toHaveBeenCalledTimes(1)
    pending.resolve(project)
    const firstResult = await first
    expect((await second).project).toBe(firstResult.project)
    expect(await repository.load('toolkit')).toEqual(loadedProject(project))
    expect(loadProject).toHaveBeenCalledTimes(1)
  })

  it('keeps successful metadata when retrying failed or malformed document modules', async () => {
    const detail: Project = {
      ...project,
      presentation: {
        kind: 'mixed',
        blocks: [
          { type: 'markdown', path: 'overview.md' },
          { type: 'code', path: 'snippets/sample.ts', language: 'typescript' },
        ],
      },
    }
    const markdown = {
      html: '<h2 id="toolkit-overview">Overview</h2>',
      headings: [{ id: 'toolkit-overview', label: 'Overview', level: 2 }],
      searchText: 'Overview',
    }
    const loadProject = vi.fn<() => Promise<Project>>(async () => detail)
    const loadDocuments = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(new Error('Deferred module failed'))
      .mockResolvedValueOnce({ markdown: {}, snippets: {} })
      .mockResolvedValueOnce({
        markdown: { 'overview.md': markdown, 'omitted.md': markdown },
        snippets: { 'snippets/sample.ts': 'fixture()' },
      })
    const repository = createProjectRepository({
      projects: { toolkit: loadProject },
      documents: { toolkit: loadDocuments },
      presentations: {},
    })

    await expect(repository.load('toolkit')).rejects.toThrow('Deferred module failed')
    await expect(repository.load('toolkit')).rejects.toThrow('Invalid compiled Markdown')
    const loaded = await repository.load('toolkit')
    expect(loaded.documents.markdown).toEqual({ 'overview.md': markdown })
    expect(loaded.documents.snippets).toEqual({ 'snippets/sample.ts': 'fixture()' })
    expect(loadProject).toHaveBeenCalledTimes(1)
    expect(loadDocuments).toHaveBeenCalledTimes(3)
  })

  it('rejects unknown and prototype-derived keys and mismatched project details', async () => {
    const projectLookup = vi.fn<() => Promise<Project>>(async () => project)
    const repository = createProjectRepository({
      projects: { other: projectLookup },
      documents: {},
      presentations: {},
    })

    await expect(repository.load('constructor')).rejects.toThrow('No registered loader')
    await expect(repository.load('other')).rejects.toThrow('Invalid generated detail')
    await expect(repository.load('other')).rejects.toThrow('Invalid generated detail')
    expect(projectLookup).toHaveBeenCalledTimes(2)
  })

  it('loads only explicit custom Vue keys and evicts failed module promises', async () => {
    const component = { setup: () => () => 'Fixture body' }
    const loader = vi
      .fn<() => Promise<unknown>>()
      .mockResolvedValueOnce({ default: {} })
      .mockResolvedValueOnce({ default: component })
    const repository = createProjectRepository({
      projects: {},
      documents: {},
      presentations: { 'toolkit/presentation': loader },
    })

    await expect(repository.loadPresentation('toolkit/arbitrary')).rejects.toThrow(
      'No registered loader',
    )
    await expect(repository.loadPresentation('toolkit/presentation')).rejects.toThrow(
      'Invalid custom presentation',
    )
    const first = repository.loadPresentation('toolkit/presentation')
    const second = repository.loadPresentation('toolkit/presentation')
    expect(first).toBe(second)
    expect(await first).toBe(component)
    expect(await repository.loadPresentation('toolkit/presentation')).toBe(component)
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('times out a shared detail load and ignores its late resolution after retry', async () => {
    vi.useFakeTimers()
    try {
      const stalled = deferred<Project>()
      const loadProject = vi
        .fn<() => Promise<Project>>()
        .mockReturnValueOnce(stalled.promise)
        .mockResolvedValueOnce(project)
      const repository = createProjectRepository({
        projects: { toolkit: loadProject },
        documents: {},
        presentations: {},
      })

      const attempts = Promise.allSettled([repository.load('toolkit'), repository.load('toolkit')])
      expect(loadProject).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(projectResourceTimeoutMs)
      const outcomes = await attempts
      expect(
        outcomes.every(
          (outcome) =>
            outcome.status === 'rejected' &&
            outcome.reason instanceof Error &&
            outcome.reason.message === 'Timed out loading toolkit',
        ),
      ).toBe(true)

      const retried = await repository.load('toolkit')
      stalled.resolve({ ...project, title: 'Stale content' })
      await stalled.promise
      expect((await repository.load('toolkit')).project).toBe(retried.project)
      expect(loadProject).toHaveBeenCalledTimes(2)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps metadata available when a compiled document stalls', async () => {
    vi.useFakeTimers()
    try {
      const stalled = deferred<unknown>()
      const started = deferred<void>()
      const detail: Project = {
        ...project,
        presentation: { kind: 'markdown', documents: [{ path: 'overview.md' }] },
      }
      const loadProject = vi.fn<() => Promise<Project>>(async () => detail)
      const loadDocuments = vi
        .fn<() => Promise<unknown>>()
        .mockImplementationOnce(() => {
          started.resolve()
          return stalled.promise
        })
        .mockResolvedValueOnce({
          markdown: {
            'overview.md': { html: '<p>Fixture</p>', headings: [], searchText: 'Fixture' },
          },
          snippets: {},
        })
      const repository = createProjectRepository({
        projects: { toolkit: loadProject },
        documents: { toolkit: loadDocuments },
        presentations: {},
      })

      const attempts = Promise.allSettled([repository.load('toolkit')])
      await started.promise
      await vi.advanceTimersByTimeAsync(projectResourceTimeoutMs)
      expect(await attempts).toEqual([
        { status: 'rejected', reason: new Error('Timed out loading toolkit') },
      ])
      expect((await repository.load('toolkit')).documents.markdown['overview.md']?.searchText).toBe(
        'Fixture',
      )
      stalled.reject(new Error('Late compiled module failure'))
      expect(loadProject).toHaveBeenCalledTimes(1)
      expect(loadDocuments).toHaveBeenCalledTimes(2)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('starts fresh after a stalled custom module timer and retains the successful retry', async () => {
    vi.useFakeTimers()
    try {
      const stalled = deferred<unknown>()
      const component = { setup: () => () => 'Fixture body' }
      const key = 'toolkit/presentation'
      const loadComponent = vi
        .fn<() => Promise<unknown>>()
        .mockReturnValueOnce(stalled.promise)
        .mockResolvedValueOnce({ default: component })
      const repository = createProjectRepository({
        projects: {},
        documents: {},
        presentations: { [key]: loadComponent },
      })

      const first = repository.loadPresentation(key)
      expect(repository.loadPresentation(key)).toBe(first)
      const attempts = Promise.allSettled([first])
      await vi.advanceTimersByTimeAsync(projectResourceTimeoutMs)
      expect(await attempts).toEqual([
        { status: 'rejected', reason: new Error('Timed out loading toolkit/presentation') },
      ])
      expect(await repository.loadPresentation(key)).toBe(component)
      stalled.resolve({ default: { setup: () => () => 'Outdated body' } })
      await stalled.promise
      expect(await repository.loadPresentation(key)).toBe(component)
      expect(loadComponent).toHaveBeenCalledTimes(2)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('uses the real generated default, Markdown, mixed and custom fixture modules lazily', async () => {
    const [standalone, markdown, mixed, custom] = await Promise.all([
      projectRepository.load('fixture-toolkit'),
      projectRepository.load('fixture-case-study'),
      projectRepository.load('fixture-renderer'),
      projectRepository.load('fixture-visualizer'),
    ])
    expect(standalone.project.presentation.kind).toBe('default')
    expect(standalone.documents.markdown).toEqual({})
    expect(markdown.project.presentation.kind).toBe('markdown')
    expect(Object.values(markdown.documents.markdown).length).toBeGreaterThan(0)
    expect(mixed.project.presentation.kind).toBe('mixed')
    expect(Object.values(mixed.documents.snippets).length).toBeGreaterThan(0)
    expect(custom.project.presentation.kind).toBe('custom')
    if (custom.project.presentation.kind !== 'custom') throw new Error('Expected custom fixture.')
    await expect(
      projectRepository.loadPresentation(custom.project.presentation.key),
    ).resolves.toBeTruthy()
  })

  it('resolves related roles, category and technology from the eager catalog', () => {
    const summary = getProjectSummary('fixture-renderer')
    if (!summary) throw new Error('Expected a renderer fixture.')
    const { roles, technologies, categories } = getProjectContext(summary)
    expect(categories.map(({ id }) => id)).toEqual(summary.categoryIds)
    expect(technologies.map(({ id }) => id)).toEqual(summary.technologyIds)
    expect(roles.map(({ id }) => id)).toEqual(summary.roleIds)
    expect(getStudioForRole('fixture-engineer')?.id).toBe('fixture-studio')
    expect(
      getRelatedProjects(summary).map(({ relation, target }) => [relation.kind, target.id]),
    ).toEqual([['depends-on', 'fixture-toolkit']])
  })
})

describe('project detail route loader', () => {
  it('ignores a stale resolution and unmounts without publishing a stale rejection', async () => {
    const initial = deferred<LoadedProject>()
    const latest = deferred<LoadedProject>()
    const pending = deferred<LoadedProject>()
    const projectId = ref<string | undefined>('toolkit')
    const load = vi
      .fn<(id: string) => Promise<LoadedProject>>()
      .mockReturnValueOnce(initial.promise)
      .mockReturnValueOnce(latest.promise)
      .mockReturnValueOnce(pending.promise)
    const scope = effectScope()
    const result = scope.run(() => useProjectDetail(projectId, { load }))
    if (!result) throw new Error('Expected an active scope.')
    try {
      expect(result.state.value.status).toBe('loading')
      projectId.value = 'new-toolkit'
      const next = loadedProject({ ...project, id: 'new-toolkit' })
      latest.resolve(next)
      await latest.promise
      expect(result.state.value).toEqual({ status: 'ready', detail: next })
      initial.resolve(loadedProject(project))
      await initial.promise
      expect(result.state.value).toEqual({ status: 'ready', detail: next })

      projectId.value = 'last-toolkit'
      expect(result.state.value.status).toBe('loading')
    } finally {
      scope.stop()
    }
    pending.reject(new Error('A previous visit failed'))
    await expect(pending.promise).rejects.toThrow('A previous visit failed')
    expect(result.state.value.status).toBe('loading')
  })

  it('switches from a real failure to pending and ready on retry', async () => {
    const next = loadedProject(project)
    const load = vi
      .fn<(id: string) => Promise<LoadedProject>>()
      .mockRejectedValueOnce(new Error('Fetch failed'))
      .mockResolvedValueOnce(next)
    const scope = effectScope()
    const result = scope.run(() => useProjectDetail('toolkit', { load }))
    if (!result) throw new Error('Expected an active scope.')
    try {
      await vi.waitFor(() => expect(result.state.value.status).toBe('error'))
      const retrying = result.load()
      expect(result.state.value.status).toBe('loading')
      await retrying
      expect(result.state.value).toEqual({ status: 'ready', detail: next })
    } finally {
      scope.stop()
    }
  })
})

import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, isReadonly, type Component, type PropType } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { compileMarkdown } from '../../scripts/content/markdown'
import type { ProjectSummary } from '../../src/domain/content/catalog-types'
import type { ProjectDocuments } from '../../src/domain/content/document-types'
import { projectSchema, type AssetRecord, type Project, type Technology } from '../../src/domain/content/schema'
import ProjectDocument from '../../src/features/projects/ProjectDocument.vue'
import ProjectHeader from '../../src/features/projects/ProjectHeader.vue'
import ProjectMarkdown from '../../src/features/projects/presentation/ProjectMarkdown.vue'
import CustomPresentation from '../../src/features/projects/presentation/CustomPresentation.vue'
import { presentationTimeoutMs } from '../../src/features/projects/presentation/useCustomPresentation'

const project = projectSchema.parse({
  schemaVersion: 1,
  id: 'document-test',
  title: 'Document fixture',
  summary: 'A project used to check presentation behavior.',
  kind: 'developer-tool',
  disclosure: 'public',
  categoryIds: ['tools'],
  technologyIds: ['typescript'],
  presentation: { kind: 'default' },
})

const links = [{ label: 'Author source', url: 'https://example.test/project' }]
const scopes: ProjectDocuments = { markdown: {}, snippets: {} }
const technologies: readonly Technology[] = [{ id: 'typescript', label: 'TypeScript', kind: 'language' }]
const renderPresentation = async (): Promise<Component> =>
  defineComponent({ name: 'TestCustomView', render: () => h('p', 'Custom output') })
const openProject = async () => {}
const image = {
  kind: 'image',
  id: 'projects/document-test/cover.webp',
  path: 'media/projects/document-test/cover.webp',
  mime: 'image/webp',
  bytes: 530,
  width: 900,
  height: 600,
} satisfies AssetRecord

const props = {
  technologies,
  documents: scopes,
  getAsset: (id: string) => id === image.id ? image : undefined,
  resolveAsset: (id: string) => id === image.id ? '/portfolio-engine/' + image.path : undefined,
  openProject,
  loadPresentation: renderPresentation,
}

function generateMarkdown(source: string, name = 'overview.md') {
  return compileMarkdown(source, {
    source: name,
    projectId: project.id,
    basePath: '/portfolio-engine/',
    routePaths: new Set(['/projects/']),
    assets: new Map([[image.id, image]]),
  })
}

describe('project documents', () => {
  it('shares one focusable title and a native return link with approved facts', async () => {
    const router = createRouter({
      history: createMemoryHistory('/portfolio-engine/'),
      routes: [{ path: '/projects/', name: 'projects', component: { template: '<div />' } }],
    })
    await router.push({ name: 'projects' })
    const summary: ProjectSummary = {
      ...project,
      tags: [],
      related: [],
      roleIds: [],
      status: 'maintained',
      period: { start: { precision: 'month', value: '2021-08' }, end: { kind: 'ongoing' } },
    }
    const onReturn = vi.fn<(event: MouseEvent) => Promise<void>>(async (event) => {
      event.preventDefault()
    })
    const header = mount(ProjectHeader, {
      global: { plugins: [router] },
      props: { project: summary, technologies, categoryLabels: ['Developer tools'], returnTo: { name: 'projects', query: { view: 'explorer' } }, onReturn },
    })
    expect(header.findAll('h1')).toHaveLength(1)
    expect(header.get('h1').attributes('tabindex')).toBe('-1')
    expect(header.get('h1').text()).toBe('Document fixture')
    expect(header.text()).toContain('Developer tools')
    expect(header.text()).toContain('TypeScript')
    expect(header.text()).toContain('Maintained')
    expect(header.text()).toContain('Aug 2021 to present')
    expect(header.get('a').attributes('href')).toBe('/portfolio-engine/projects/?view=explorer')
    await header.get('a').trigger('click')
    expect(onReturn).toHaveBeenCalledOnce()
  })

  it('omits empty default sections and uses approved cover dimensions when supplied', async () => {
    const body = mount(ProjectDocument, { props: { ...props, project } })
    expect(body.text()).toBe('')
    expect(body.find('h1').exists()).toBe(false)
    expect(body.find('figure').exists()).toBe(false)

    await body.setProps({ project: { ...project, cover: { assetId: image.id, alt: 'Document cover' } } })
    expect(body.get('img').attributes()).toMatchObject({
      width: '900',
      height: '600',
      alt: 'Document cover',
      src: '/portfolio-engine/media/projects/document-test/cover.webp',
    })
    expect(body.get('[role="status"]').text()).toBe('Loading image')
  })

  it('renders generated Markdown before default sections with keyboard-local code and tables', () => {
    const source = [
      '## Implementation', '', 'A **typed** boundary.', '',
      '~~~ts', 'const sample = "<em>source</em>"', '~~~', '',
      '| Item | Details |', '| --- | --- |', '| Sample | Column |',
    ].join('\n')
    const body = mount(ProjectDocument, {
      props: {
        ...props,
        project: {
          ...project,
          links,
          presentation: { kind: 'markdown', documents: [{ path: 'overview.md' }] },
        },
        documents: { markdown: { 'overview.md': generateMarkdown(source) }, snippets: {} },
      },
    })
    expect(body.findAll('h2').map((heading) => heading.text())).toEqual(['Implementation', 'Links'])
    expect(body.get('strong').text()).toBe('typed')
    expect(body.get('pre').attributes()).toMatchObject({
      role: 'region', tabindex: '0', 'aria-label': 'Code sample',
    })
    expect(body.get('pre').text()).toContain('<em>source</em>')
    expect(body.find('pre em').exists()).toBe(false)
    expect(body.get('.markdown-table').attributes('tabindex')).toBe('0')
    expect(body.get('th').text()).toBe('Item')
  })

  it('reserves inline Markdown media and settles the skeleton on actual load and error', async () => {
    const body = mount(ProjectMarkdown, {
      props: { document: generateMarkdown('## Media\n\n![Authored cover](asset:' + image.id + ')') },
    })
    expect(body.get('.markdown-image-frame').attributes('aria-busy')).toBe('true')
    expect(body.get('img').attributes()).toMatchObject({
      alt: 'Authored cover', width: '900', height: '600', loading: 'lazy',
    })
    expect(body.get('[role="status"]').attributes('hidden')).toBeDefined()
    await body.get('img').trigger('load')
    expect(body.get('.markdown-image-frame').attributes('aria-busy')).toBeUndefined()
    expect(body.get('[role="status"]').attributes('hidden')).toBeDefined()

    await body.setProps({ document: generateMarkdown('## Media\n\n![Alternate view](asset:' + image.id + ')') })
    expect(body.get('.markdown-image-frame').attributes('aria-busy')).toBe('true')
    await body.get('img').trigger('error')
    expect(body.get('.markdown-image-frame').attributes('aria-busy')).toBeUndefined()
    expect(body.get('img').attributes('alt')).toBe('Alternate view')
    expect(body.get('[role="status"]').attributes('hidden')).toBeUndefined()
    expect(body.get('[role="status"]').text()).toBe('Image could not load.')
  })

  it('keeps a native href while using client navigation for an approved internal link', async () => {
    const router = createRouter({
      history: createMemoryHistory('/portfolio-engine/'),
      routes: [
        { path: '/projects/', name: 'projects', component: { template: '<div />' } },
        { path: '/projects/document-test/', name: 'document', component: { template: '<div />' } },
      ],
    })
    await router.push({ name: 'document' })
    const body = mount(ProjectMarkdown, {
      global: { plugins: [router] },
      props: { document: generateMarkdown('## Overview\n\n[All projects](/projects/)') },
    })
    expect(body.get('a').attributes('href')).toBe('/portfolio-engine/projects/')
    await body.get('a').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('projects')
  })

  it('renders all mixed blocks in order and leaves top-level fields out of mixed ownership', async () => {
    const load = vi.fn<(key: string) => Promise<Component>>(renderPresentation)
    const body = mount(ProjectDocument, {
      global: {
        stubs: {
          ProjectGallery: { props: ['title'], template: '<h2>{{ title }}</h2>' },
          ProjectVideo: { props: ['video'], template: '<div><h2>{{ video.title }}</h2><slot name="transcript" /></div>' },
          ProjectDiagram: { props: ['title'], template: '<h2>{{ title }}</h2>' },
          ProjectCode: { props: ['title', 'code'], template: '<div><h2>{{ title }}</h2><code>{{ code }}</code></div>' },
        },
      },
      props: {
        ...props,
        loadPresentation: load,
        project: {
          ...project,
          cover: { assetId: image.id, alt: 'Hidden top-level cover' },
          links: [{ label: 'Top level only', url: 'https://example.test/hidden' }],
          contributions: [{ summary: 'Top-level contribution' }],
          presentation: {
            kind: 'mixed',
            blocks: [
              { type: 'markdown', path: 'overview.md' },
              { type: 'gallery', title: 'Gallery block', images: [{ assetId: image.id, alt: 'Gallery asset' }] },
              { type: 'video', video: { assetId: 'projects/document-test/video.webm', transcript: 'transcript.md', title: 'Video block', audio: 'none' } },
              { type: 'diagram', title: 'Diagram block', image: { assetId: image.id, alt: 'Diagram asset' } },
              { type: 'code', title: 'Code block', path: 'snippets/sample.ts', language: 'TypeScript' },
              { type: 'metrics', title: 'Metrics block', metrics: [{ label: 'Sample size', value: '12', context: 'Local measurement', methodology: 'Fixed steps', evidence: { label: 'Measurement notes', url: 'https://example.test/evidence' } }] },
              { type: 'contributions', title: 'Contributions block', contributions: [{ summary: 'Authored contribution' }] },
              { type: 'links', title: 'Links block', links },
              { type: 'custom', title: 'Custom block', key: 'document-test/addon' },
            ],
          },
        },
        documents: {
          markdown: {
            'overview.md': generateMarkdown('## Markdown block'),
            'transcript.md': generateMarkdown('Approved transcript body.', 'transcript.md'),
          },
          snippets: { 'snippets/sample.ts': 'const sample = 1' },
        },
      },
    })

    expect(body.get('[role="status"]').text()).toBe('Loading project presentation')
    await flushPromises()
    expect(body.findAll('h2').map((heading) => heading.text())).toEqual([
      'Markdown block', 'Gallery block', 'Video block', 'Diagram block', 'Code block',
      'Metrics block', 'Contributions block', 'Links block', 'Custom block',
    ])
    expect(body.text()).toContain('Approved transcript body.')
    expect(body.text()).toContain('Local measurement')
    expect(body.text()).toContain('Method: Fixed steps')
    expect(body.text()).toContain('Authored contribution')
    expect(body.text()).toContain('Custom output')
    expect(body.text()).not.toContain('Top level only')
    expect(body.text()).not.toContain('Top-level contribution')
    expect(body.find('figure').exists()).toBe(false)
    expect(body.find('h1').exists()).toBe(false)
    expect(load).toHaveBeenCalledWith('document-test/addon')
  })

  it('exposes readonly authored context to a full custom component', async () => {
    const custom = defineComponent({
      name: 'TestContextView',
      props: {
        project: { type: Object as PropType<Readonly<Project>>, required: true },
        technologies: { type: Array as PropType<readonly Technology[]>, required: true },
        resolveAsset: { type: Function as PropType<(id: string) => string | undefined>, required: true },
        openProject: { type: Function as PropType<(id: string) => Promise<void>>, required: true },
      },
      setup(context) {
        expect(isReadonly(context.project)).toBe(true)
        expect(isReadonly(context.project.categoryIds)).toBe(true)
        expect(isReadonly(context.technologies)).toBe(true)
        expect(context.resolveAsset(image.id)).toBe('/portfolio-engine/' + image.path)
        return () => h('button', { onClick: () => void context.openProject('other-project') }, context.project.title)
      },
    })
    const navigate = vi.fn<(id: string) => Promise<void>>(async () => {})
    const body = mount(ProjectDocument, {
      props: {
        ...props,
        loadPresentation: async () => custom,
        openProject: navigate,
        project: { ...project, links, presentation: { kind: 'custom', key: 'document-test/presentation', searchText: 'Custom summary' } },
      },
    })
    await flushPromises()
    await body.get('button').trigger('click')
    expect(navigate).toHaveBeenCalledWith('other-project')
    expect(body.find('a').exists()).toBe(false)
  })
})

describe('custom presentation recovery', () => {
  const host = { ...props, presentationKey: 'document-test/presentation', project }

  it.each(['import', 'setup', 'render'] as const)('isolates a %s failure and retries', async (failure) => {
    const load = vi.fn<(key: string) => Promise<Component>>(renderPresentation)
    if (failure === 'import') {
      load.mockRejectedValueOnce(new Error('Load failed'))
    } else {
      load.mockResolvedValueOnce(defineComponent({
        name: 'TestFailedCustomView',
        setup() {
          if (failure === 'setup') throw new Error('Setup failed')
          return () => { throw new Error('Render failed') }
        },
      }))
    }
    const wrapper = mount(CustomPresentation, {
      attachTo: document.body,
      props: { ...host, loadPresentation: load },
    })
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Project presentation could not load')
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Custom output')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.element)
    expect(load).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('offers an explicit page reload after a repeated persistent failure', async () => {
    const load = vi.fn<(key: string) => Promise<Component>>().mockRejectedValue(new Error('Load failed'))
    const wrapper = mount(CustomPresentation, { props: { ...host, loadPresentation: load } })
    await flushPromises()
    expect(wrapper.findAll('button').map((button) => button.text())).toEqual(['Try again'])
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('button').map((button) => button.text())).toEqual(['Try again', 'Reload page'])
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('times out a stalled loader and ignores its late success after retry', async () => {
    vi.useFakeTimers()
    try {
      let resolveLate: ((component: Component) => void) | undefined
      const load = vi.fn<(key: string) => Promise<Component>>(renderPresentation).mockReturnValueOnce(
        new Promise((resolve) => { resolveLate = resolve }),
      )
      const wrapper = mount(CustomPresentation, { props: { ...host, loadPresentation: load } })
      await vi.advanceTimersByTimeAsync(presentationTimeoutMs)
      expect(wrapper.find('[role="alert"]').exists()).toBe(true)
      await wrapper.get('button').trigger('click')
      await vi.advanceTimersByTimeAsync(0)
      resolveLate?.(defineComponent({ name: 'LateTestView', render: () => h('p', 'Stale content') }))
      await vi.advanceTimersByTimeAsync(0)
      expect(wrapper.text()).toContain('Custom output')
      expect(wrapper.text()).not.toContain('Stale content')
    } finally {
      vi.useRealTimers()
    }
  })
})

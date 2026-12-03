import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useProjectQuery } from '../../src/features/projects/useProjectQuery'
import { projectSearch, type SearchResponse } from '../../src/features/search/searchService'
import ProjectsPage from '../../src/views/ProjectsPage.vue'

vi.mock('@/features/projects/useProjectQuery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/features/projects/useProjectQuery')>()
  return { ...actual, useProjectQuery: vi.fn<typeof actual.useProjectQuery>(actual.useProjectQuery) }
})

vi.mock('@/features/search/searchService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/features/search/searchService')>()
  return {
    ...actual,
    projectSearch: {
      search: vi.fn<typeof actual.projectSearch.search>(actual.projectSearch.search),
      searchReady: vi.fn<typeof actual.projectSearch.searchReady>(actual.projectSearch.searchReady),
    },
  }
})

enableAutoUnmount(afterEach)

async function projectsPage(path = '/projects/') {
  const page = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory('/portfolio-engine/'),
    routes: [
      { name: 'projects', path: '/projects/', component: page },
      { name: 'project', path: '/projects/:projectId/', component: page },
    ],
  })
  await router.push(path)
  const wrapper = mount(ProjectsPage, {
    attachTo: document.body,
    global: { plugins: [router, createPinia()], stubs: { ProjectGraphLoader: true } },
  })
  const titles = () => wrapper.findAll('a[data-focus-key^="project:"]').map((link) => link.text())
  return { wrapper, router, titles }
}

describe('Projects views', () => {
  it('starts on authored Showcase ranks and uses native project and mode links', async () => {
    const { wrapper, titles } = await projectsPage()
    expect(wrapper.get('h1').text()).toBe('Projects')
    expect(wrapper.get('.project-count').text()).toBe('2 featured projects')
    expect(wrapper.get('[aria-current="page"]').text()).toBe('Showcase')
    expect(wrapper.get('nav[aria-label="Project views"] a[href*="view=explorer"]').text()).toBe('Explorer')
    expect(titles()).toEqual(['Fixture renderer', 'Fixture visualizer'])
    expect(wrapper.get('[data-focus-key="project:fixture-renderer"]').attributes('href')).toBe(
      '/portfolio-engine/projects/fixture-renderer/',
    )
    expect(wrapper.find('[aria-labelledby="more-matching-projects"]').exists()).toBe(false)
  })

  it('lists filtered unfeatured results below featured results and preserves URL state across modes', async () => {
    const { wrapper, router, titles } = await projectsPage('/projects/?tech=cpp')
    expect(wrapper.get('.project-count').text()).toBe('2 matching projects')
    expect(wrapper.get('#featured-projects').text()).toBe('Featured projects')
    expect(wrapper.get('#more-matching-projects').text()).toBe('More matching projects')
    expect(titles()).toEqual(['Fixture renderer', 'Fixture toolkit'])

    const explorer = wrapper.get('nav a[href*="view=explorer"]')
    expect(explorer.attributes('href')).toContain('tech=cpp')
    await explorer.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/projects/?view=explorer&tech=cpp')
    expect(wrapper.get('[aria-current="page"]').text()).toBe('Explorer')
    expect(wrapper.get('#explorer-projects').text()).toBe('Matching projects')
    expect(titles()).toEqual(['Fixture renderer', 'Fixture toolkit'])
    const toolkit = wrapper.get('a[data-focus-key="project:fixture-toolkit"]').element.closest('article')
    expect(toolkit?.querySelector('img, figure, .row-facts')).toBeNull()
  })

  it('keeps Graph URL intent and renders the matching accessible collection', async () => {
    const { wrapper, router } = await projectsPage('/projects/?view=graph&tech=cpp')
    expect(router.currentRoute.value.query.view).toBe('graph')
    expect(wrapper.findAll('nav a').map((link) => link.text())).toEqual(['Showcase', 'Explorer', 'Graph'])
    expect(wrapper.get('[aria-current="page"]').text()).toBe('Graph')
    const alternative = wrapper.get('.graph-alternative')
    expect(alternative.findAll('li a').map((link) => link.text())).toEqual(['Fixture renderer', 'Fixture toolkit'])
    expect(alternative.get('header a').attributes('href')).toBe('/portfolio-engine/projects/?view=explorer&tech=cpp')
  })

  it('clears a no-match state through one action while retaining sort and focusing search', async () => {
    const { wrapper, router, titles } = await projectsPage('/projects/?view=explorer&sort=title-asc&q=unmatched')
    await vi.waitFor(() => expect(wrapper.get('.project-count').text()).toBe('0 matching projects'))
    expect(wrapper.findAll('button').filter((button) => button.text() === 'Clear filters')).toHaveLength(1)
    expect(wrapper.findAll('h2').map((heading) => heading.text())).toContain('No matching projects')

    const clear = wrapper.findAll('button').find((button) => button.text() === 'Clear filters')
    await clear?.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ view: 'explorer', sort: 'title-asc' })
    expect(document.activeElement).toBe(wrapper.get('input[type="search"]').element)
    expect(titles()).toEqual(['Fixture case study', 'Fixture renderer', 'Fixture toolkit', 'Fixture visualizer'])
    expect(wrapper.findAll('button').some((button) => button.text() === 'Clear filters')).toBe(false)
  })

  it('shows pending search without a metadata fallback and ignores older full-text responses', async () => {
    let finishFirst!: (result: SearchResponse) => void
    let finishLatest!: (result: SearchResponse) => void
    vi.mocked(projectSearch.searchReady).mockReturnValueOnce(undefined).mockReturnValueOnce(undefined)
    vi.mocked(projectSearch.search)
      .mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve }))
      .mockImplementationOnce(() => new Promise((resolve) => { finishLatest = resolve }))

    const { wrapper, router, titles } = await projectsPage('/projects/?view=explorer&q=renderer')
    expect(wrapper.text()).toContain('Loading project results')
    expect(wrapper.find('.project-count').exists()).toBe(false)
    expect(titles()).toEqual([])

    await router.replace('/projects/?view=explorer&q=independently')
    finishLatest({ query: 'independently', projectIds: ['fixture-case-study'], hits: [{ id: 'fixture-case-study' }] })
    await flushPromises()
    expect(titles()).toEqual(['Fixture case study'])
    expect(wrapper.get('.project-count').text()).toBe('1 matching project')

    finishFirst({ query: 'renderer', projectIds: ['fixture-renderer'], hits: [{ id: 'fixture-renderer' }] })
    await flushPromises()
    expect(titles()).toEqual(['Fixture case study'])
  })

  it('keeps explicit sort authoritative over the warm rank', async () => {
    const ranking = { query: 'c++', projectIds: ['fixture-toolkit', 'fixture-renderer'], hits: [] }
    vi.mocked(projectSearch.searchReady).mockReturnValueOnce(ranking)
    const { wrapper, router, titles } = await projectsPage('/projects/?view=explorer&q=C%2B%2B')
    expect(titles()).toEqual(['Fixture toolkit', 'Fixture renderer'])
    expect(wrapper.get('option[value="featured"]').text()).toBe('Relevance')

    await wrapper.get('select').setValue('title-asc')
    await flushPromises()
    expect(titles()).toEqual(['Fixture renderer', 'Fixture toolkit'])
    expect(router.currentRoute.value.query).toMatchObject({ q: 'C++', sort: 'title-asc' })
  })

  it('keeps the query and allows retry after a load error', async () => {
    vi.mocked(projectSearch.searchReady).mockReturnValueOnce(undefined).mockReturnValueOnce(undefined)
    vi.mocked(projectSearch.search)
      .mockRejectedValueOnce(new Error('Index unavailable'))
      .mockResolvedValueOnce({ query: 'independently', projectIds: ['fixture-case-study'], hits: [] })
    const { wrapper, router, titles } = await projectsPage('/projects/?view=explorer&q=independently')
    await flushPromises()
    expect(wrapper.get('h2').text()).toBe('Project search could not load')
    expect(wrapper.find('.project-count').exists()).toBe(false)
    expect(titles()).toEqual([])
    await wrapper.findAll('button').find((button) => button.text() === 'Retry search')?.trigger('click')
    await flushPromises()
    expect(titles()).toEqual(['Fixture case study'])
    expect(router.currentRoute.value.query.q).toBe('independently')
    expect(document.activeElement).toBe(wrapper.get('input[type="search"]').element)
  })

  it('gives a real Explorer destination when no Showcase rank is authored', async () => {
    const actual = await vi.importActual<typeof import('../../src/features/projects/useProjectQuery')>(
      '../../src/features/projects/useProjectQuery',
    )
    vi.mocked(useProjectQuery).mockImplementationOnce(() => {
      const current = actual.useProjectQuery()
      return {
        ...current,
        results: computed(() => ({
          ...current.results.value,
          featured: [],
          other: current.results.value.matching,
          hasFeatured: false,
        })),
      }
    })

    const { wrapper, titles } = await projectsPage()
    expect(titles()).toEqual([])
    expect(wrapper.get('.project-count').text()).toBe('0 featured projects')
    expect(wrapper.findAll('h2').map((heading) => heading.text())).toContain('No featured projects')
    const browse = wrapper.findAll('a').find((link) => link.text() === 'Browse Explorer')
    expect(browse?.attributes('href')).toBe('/portfolio-engine/projects/?view=explorer')
  })
})

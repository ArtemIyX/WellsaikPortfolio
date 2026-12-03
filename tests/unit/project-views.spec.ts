import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useProjectQuery } from '../../src/features/projects/useProjectQuery'
import ProjectsPage from '../../src/views/ProjectsPage.vue'

vi.mock('@/features/projects/useProjectQuery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/features/projects/useProjectQuery')>()
  return { ...actual, useProjectQuery: vi.fn<typeof actual.useProjectQuery>(actual.useProjectQuery) }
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
    expect(wrapper.get('.project-count').text()).toBe('0 matching projects')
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

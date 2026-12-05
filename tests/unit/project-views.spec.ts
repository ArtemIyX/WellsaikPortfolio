import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { orderProjects } from '../../src/features/projects/projectSort'
import ProjectsPage from '../../src/views/ProjectsPage.vue'

vi.mock('@/features/projects/projectSort', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/features/projects/projectSort')>()
  return { ...actual, orderProjects: vi.fn<typeof actual.orderProjects>(actual.orderProjects) }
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
    global: { plugins: [router, createPinia()] },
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
  })

  it('lists all projects in Explorer and keeps the shared heading in place', async () => {
    const { wrapper, router, titles } = await projectsPage()
    const explorer = wrapper.get('nav a[href*="view=explorer"]')
    const heading = wrapper.get('h1').element
    await explorer.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/projects/?view=explorer')
    expect(wrapper.get('[aria-current="page"]').text()).toBe('Explorer')
    expect(wrapper.get('#explorer-projects').text()).toBe('All projects')
    expect(wrapper.get('.project-count').text()).toBe('4 projects')
    expect(wrapper.get('h1').element).toBe(heading)
    expect(titles()).toEqual(['Fixture renderer', 'Fixture visualizer', 'Fixture case study', 'Fixture toolkit'])
    const toolkit = wrapper.get('a[data-focus-key="project:fixture-toolkit"]').element.closest('article')
    expect(toolkit?.querySelector('img, figure, .row-facts')).toBeNull()
  })

  it('offers two views without filter, search, or sort controls', async () => {
    const { wrapper } = await projectsPage()
    expect(wrapper.findAll('nav[aria-label="Project views"] a').map((link) => link.text())).toEqual([
      'Showcase',
      'Explorer',
    ])
    expect(wrapper.find('input[type="search"]').exists()).toBe(false)
    expect(wrapper.find('select').exists()).toBe(false)
    expect(wrapper.find('form[aria-label="Project filters"]').exists()).toBe(false)
  })

  it('gives a real Explorer destination when no Showcase rank is authored', async () => {
    const actual = await vi.importActual<typeof import('../../src/features/projects/projectSort')>(
      '../../src/features/projects/projectSort',
    )
    vi.mocked(orderProjects).mockImplementationOnce((projects) =>
      actual.orderProjects(projects).map((project) => ({ ...project, featuredOrder: undefined })),
    )

    const { wrapper, titles } = await projectsPage()
    expect(titles()).toEqual([])
    expect(wrapper.get('.project-count').text()).toBe('0 featured projects')
    expect(wrapper.findAll('h2').map((heading) => heading.text())).toContain('No featured projects')
    const browse = wrapper.findAll('a').find((link) => link.text() === 'Browse Explorer')
    expect(browse?.attributes('href')).toBe('/portfolio-engine/projects/?view=explorer')
  })
})

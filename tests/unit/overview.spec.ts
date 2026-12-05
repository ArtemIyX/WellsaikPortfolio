import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { catalog } from '../../src/domain/content/catalog'
import OverviewPage from '../../src/views/OverviewPage.vue'

vi.mock('@/domain/content/catalog', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/domain/content/catalog')>()
  return {
    ...actual,
    catalog: structuredClone(actual.catalog),
    assetUrl(id: string | undefined) {
      const record = actual.assetRecord(id)
      return record ? actual.catalog.site.basePath + record.path : undefined
    },
  }
})

enableAutoUnmount(afterEach)
const fixture = structuredClone(catalog)

beforeEach(() => {
  Object.assign(catalog, structuredClone(fixture))
})

async function renderOverview() {
  const page = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(catalog.site.basePath),
    routes: [
      { name: 'overview', path: '/', component: page },
      { name: 'projects', path: '/projects/', component: page },
      { name: 'career', path: '/career/', component: page },
      { name: 'project', path: '/projects/:projectId/', component: page },
      { name: 'studio', path: '/career/studios/:studioId/', component: page },
    ],
  })
  await router.push({ name: 'overview' })
  return mount(OverviewPage, { global: { plugins: [router] } })
}

describe('Overview', () => {
  it('renders authored identity with native navigation and the local CV action', async () => {
    catalog.profile.location = 'Riga'
    const view = await renderOverview()

    expect(view.findAll('h1')).toHaveLength(1)
    expect(view.get('h1').attributes('tabindex')).toBe('-1')
    expect(view.get('h1').text()).toBe(catalog.profile.name)
    expect(view.get('.role').text()).toBe(catalog.profile.title)
    expect(view.get('.biography').text()).toBe(catalog.profile.biography)
    expect(view.findAll('.profile-details li').map((item) => item.text())).toEqual([
      catalog.profile.specialization,
      'Riga',
    ])
    const actions = view.findAll('.actions a')
    expect(actions.map((link) => link.text())).toEqual(['View projects', 'View career', 'Open CV'])
    expect(actions.map((link) => link.attributes('href'))).toEqual([
      '/portfolio-engine/projects/',
      '/portfolio-engine/career/',
      '/portfolio-engine/media/profile/fixture-cv.pdf',
    ])
    expect(view.get('.actions a[target="_blank"]').attributes('rel')).toBe('noopener noreferrer')
  })

  it('honors profile selection order independently of catalog and Showcase ranks', async () => {
    catalog.profile.featuredProjectIds = ['fixture-visualizer', 'fixture-renderer']
    catalog.profile.highlights = [
      { label: 'Second phase', detail: 'Built the display.', projectId: 'fixture-visualizer' },
      { label: 'First phase', detail: 'Prepared the rendering pipeline.', roleId: 'fixture-engineer' },
      { label: 'Independent work', detail: 'Wrote the supporting documentation.' },
    ]
    const view = await renderOverview()
    const projects = view.get('[aria-labelledby="selected-projects"]')
    const highlights = view.get('[aria-labelledby="career-highlights"]')

    expect(projects.findAll('h3').map((heading) => heading.text())).toEqual([
      'Fixture visualizer',
      'Fixture renderer',
    ])
    expect(projects.findAll('h3 a').map((link) => link.attributes('href'))).toEqual([
      '/portfolio-engine/projects/fixture-visualizer/',
      '/portfolio-engine/projects/fixture-renderer/',
    ])
    expect(highlights.findAll('h3').map((heading) => heading.text())).toEqual([
      'Second phase',
      'First phase',
      'Independent work',
    ])
    expect(highlights.get('a[aria-label="View project for Second phase"]').attributes('href')).toBe(
      '/portfolio-engine/projects/fixture-visualizer/',
    )
    expect(highlights.get('a[aria-label="View studio for First phase"]').attributes('href')).toBe(
      '/portfolio-engine/career/studios/fixture-studio/',
    )
    expect(highlights.findAll('.highlight-links')).toHaveLength(2)
  })

  it('omits absent optional identity, selection, highlights, and CV', async () => {
    catalog.profile.featuredProjectIds = []
    delete catalog.profile.highlights
    delete catalog.profile.specialization
    delete catalog.profile.location
    delete catalog.contacts.cv
    const view = await renderOverview()

    expect(view.find('.profile-details').exists()).toBe(false)
    expect(view.find('.portfolio-sections').exists()).toBe(false)
    expect(view.findAll('.actions a').map((link) => link.text())).toEqual(['View projects', 'View career'])
    expect(view.find('img, video').exists()).toBe(false)
    expect(view.find('[aria-busy="true"]').exists()).toBe(false)
  })

  it.each(['missing.pdf', 'projects/fixture-renderer/diagram.svg'])(
    'hides the CV action when %s is missing or not a PDF, with a text-only selected project',
    async (assetId) => {
      catalog.contacts.cv = { assetId, label: 'Test CV' }
      catalog.profile.featuredProjectIds = ['fixture-toolkit']
      const view = await renderOverview()
      const projects = view.get('[aria-labelledby="selected-projects"]')

      expect(view.text()).not.toContain('Open CV')
      expect(projects.get('h3 a').text()).toBe('Fixture toolkit')
      expect(projects.find('img, video, figure').exists()).toBe(false)
    },
  )
})

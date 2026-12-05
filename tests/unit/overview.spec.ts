import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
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
  return mount(OverviewPage, { global: { plugins: [router, createPinia()] } })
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
    const view = await renderOverview()
    const projects = view.get('[aria-labelledby="selected-projects"]')

    expect(projects.findAll('h3').map((heading) => heading.text())).toEqual([
      'Fixture visualizer',
      'Fixture renderer',
    ])
    expect(projects.findAll('h3 a').map((link) => link.attributes('href'))).toEqual([
      '/portfolio-engine/projects/fixture-visualizer/',
      '/portfolio-engine/projects/fixture-renderer/',
    ])
  })

  it('shows the latest started ongoing role and links Career to the full timeline', async () => {
    const ongoing = catalog.roles.find((role) => role.period?.end.kind === 'ongoing')
    if (!ongoing) throw new Error('Missing ongoing employment fixture')
    catalog.roles = [
      ...catalog.roles,
      {
        ...ongoing,
        id: 'later-started-role',
        title: 'Latest ongoing role',
        period: { start: { precision: 'month', value: '2024-06' }, end: { kind: 'ongoing' } },
      },
      {
        ...ongoing,
        id: 'future-role',
        title: 'Future role',
        period: { start: { precision: 'year', value: '2199' }, end: { kind: 'ongoing' } },
      },
    ]
    const view = await renderOverview()
    const career = view.get('[aria-labelledby="overview-career-title"]')
    const link = career.get('h2 a')
    expect(link.text()).toBe('Career history')
    expect(career.findAll('a')).toHaveLength(1)
    expect(link.attributes('href')).toBe('/portfolio-engine/career/')
    expect(career.get('.overview-current-role').text()).toBe('Latest ongoing role · Fixture studio')
    expect(career.findAll('.overview-career-dates').map((label) =>
      label.findAll('strong, span').map((part) => part.text()),
    )).toEqual([
      ['Fixture studio', '2019–2023'],
      ['Fixture studio', '2022–Present'],
      ['Fixture studio', '2024–Present'],
    ])
  })

  it('keeps the Career link when no current role or selected projects are authored', async () => {
    catalog.profile.featuredProjectIds = []
    catalog.roles = catalog.roles.filter((role) => !role.period)
    delete catalog.profile.specialization
    delete catalog.profile.location
    delete catalog.contacts.cv
    const view = await renderOverview()

    expect(view.find('.profile-details').exists()).toBe(false)
    expect(view.find('[aria-labelledby="selected-projects"]').exists()).toBe(false)
    expect(view.get('#overview-career-title a').text()).toBe('Career history')
    expect(view.find('.overview-career-timeline').exists()).toBe(false)
    expect(view.find('.overview-current-role').exists()).toBe(false)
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

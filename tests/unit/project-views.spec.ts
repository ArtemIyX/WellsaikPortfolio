import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { packProjectTiles, projectTileDimensions } from '../../src/features/projects/packProjectTiles'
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
  it.each([288, 358, 518, 760, 1536])(
    'fills the weighted Grid without holes at a width of %i',
    (width) => {
      const weights = [10, 10, 7, 7, 5, 2.5, 2.49, ...Array<number>(25).fill(1)]
      const orientations = [
        'landscape', 'landscape', 'landscape', 'landscape', 'portrait', 'landscape',
      ] as const
      const sizes = weights.map((weight, index) => projectTileDimensions(weight, orientations[index]))
      const layout = packProjectTiles(sizes, width, 136)
      expect(layout).toBeDefined()
      const { height, rects } = layout!
      const area = ({ width, height }: { width: number; height: number }) => width * height
      const unit = area(rects.at(-1)!)

      expect(rects).toHaveLength(weights.length)
      expect(rects.reduce((sum, tile) => sum + area(tile), 0)).toBeCloseTo(width * height, 5)
      for (const [index, tile] of rects.entries()) {
        expect(tile.x).toBeGreaterThanOrEqual(0)
        expect(tile.y).toBeGreaterThanOrEqual(0)
        expect(tile.x + tile.width).toBeLessThanOrEqual(width + 0.001)
        expect(tile.y + tile.height).toBeLessThanOrEqual(height + 0.001)
        expect(area(tile) / unit).toBeCloseTo(weights[index]!, 8)
        const orientation = orientations[index]
        const orientationMatches =
          orientation === undefined ||
          (orientation === 'portrait' ? tile.height > tile.width : tile.width > tile.height)
        expect(orientationMatches).toBe(true)

        for (const next of rects.slice(index + 1)) {
          const overlapX = Math.min(tile.x + tile.width, next.x + next.width) - Math.max(tile.x, next.x)
          const overlapY = Math.min(tile.y + tile.height, next.y + next.height) - Math.max(tile.y, next.y)
          expect(Math.min(overlapX, overlapY)).toBeLessThanOrEqual(0.001)
        }
      }
    },
  )

  it.each([280, 1536])('normalizes large grid weights at width %i', (width) => {
    const sizes = [
      projectTileDimensions(Number.MAX_VALUE, 'landscape'),
      projectTileDimensions(Number.MAX_VALUE / 2, 'portrait'),
    ]
    const layout = packProjectTiles(sizes, width, 136)
    expect(layout).toBeDefined()
    const { height, rects } = layout!
    expect(Number.isFinite(height)).toBe(true)
    expect(rects).toHaveLength(2)
    for (const rect of rects) {
      expect(Object.values(rect).every(Number.isFinite)).toBe(true)
      expect(Math.min(rect.width, rect.height)).toBeGreaterThan(44)
    }
    const areas = rects.map((rect) => rect.width * rect.height)
    expect(areas[0]! / areas[1]!).toBeCloseTo(2)
  })

  it.each([280, 1536])('rejects unusably small packed tiles at width %i', (width) => {
    expect(packProjectTiles([
      projectTileDimensions(1, undefined),
      projectTileDimensions(0.0001, undefined),
    ], width, 136)).toBeUndefined()
    expect(packProjectTiles([
      projectTileDimensions(Number.MAX_VALUE, undefined),
      projectTileDimensions(Number.MIN_VALUE, undefined),
    ], width, 136)).toBeUndefined()
  })

  it('uses the flow layout and keeps every link focusable when weights cannot be packed', async () => {
    const width = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(350)
    vi.stubGlobal('ResizeObserver', class {
      observe = vi.fn<ResizeObserver['observe']>()
      disconnect = vi.fn<ResizeObserver['disconnect']>()
    })
    const root = document.documentElement
    const originalFontSize = root.style.fontSize
    root.style.fontSize = '16px'
    const actual = await vi.importActual<typeof import('../../src/features/projects/projectSort')>(
      '../../src/features/projects/projectSort',
    )
    vi.mocked(orderProjects).mockImplementationOnce((projects) =>
      actual.orderProjects(projects).map((project) => ({
        ...project,
        gridImportance: project.id === 'fixture-toolkit' ? 0.0001 : 1,
      })),
    )

    try {
      const { wrapper, titles } = await projectsPage()
      expect(width).toHaveBeenCalled()
      expect(wrapper.get('.project-grid').attributes('data-packed')).toBeUndefined()
      expect(titles()).toHaveLength(4)
      for (const link of wrapper.findAll<HTMLAnchorElement>('.tile-link')) {
        expect(link.attributes('href')).toMatch(/^\/portfolio-engine\/projects\/.+\/$/)
        link.element.focus()
        expect(document.activeElement).toBe(link.element)
      }
    } finally {
      root.style.fontSize = originalFontSize
      vi.unstubAllGlobals()
      width.mockRestore()
    }
  })

  it('opens the full weighted Grid with native project and layout links', async () => {
    const { wrapper, titles } = await projectsPage()
    expect(wrapper.get('h1').text()).toBe('Projects')
    expect(wrapper.get('.project-count').text()).toBe('4 projects')
    expect(wrapper.get('[aria-current="page"]').text()).toBe('Grid')
    expect(wrapper.get('nav[aria-label="Project layout"] a[href*="layout=list"]').text()).toBe('List')
    expect(titles()).toEqual(['Fixture renderer', 'Fixture visualizer', 'Fixture case study', 'Fixture toolkit'])
    expect(wrapper.get('[data-focus-key="project:fixture-renderer"]').attributes('href')).toBe(
      '/portfolio-engine/projects/fixture-renderer/',
    )
  })

  it('lists all projects and keeps the shared heading in place', async () => {
    const { wrapper, router, titles } = await projectsPage()
    const list = wrapper.get('nav a[href*="layout=list"]')
    const heading = wrapper.get('h1').element
    await list.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/projects/?layout=list')
    expect(wrapper.get('[aria-current="page"]').text()).toBe('List')
    expect(wrapper.get('section[aria-labelledby="project-view-list"] h2').text()).toBe('All projects')
    expect(wrapper.get('.project-count').text()).toBe('4 projects')
    expect(wrapper.get('h1').element).toBe(heading)
    expect(titles()).toEqual(['Fixture renderer', 'Fixture visualizer', 'Fixture case study', 'Fixture toolkit'])
    const toolkit = wrapper.get('a[data-focus-key="project:fixture-toolkit"]').element.closest('article')
    expect(toolkit?.querySelector('img, figure, .row-facts')).toBeNull()
  })

  it('offers two views without filter, search, or sort controls', async () => {
    const { wrapper } = await projectsPage()
    expect(wrapper.findAll('nav[aria-label="Project layout"] a').map((link) => link.text())).toEqual([
      'Grid',
      'List',
    ])
    expect(wrapper.find('input[type="search"]').exists()).toBe(false)
    expect(wrapper.find('select').exists()).toBe(false)
    expect(wrapper.find('form[aria-label="Project filters"]').exists()).toBe(false)
  })

  it('keeps projects without featured ranks in the Grid', async () => {
    const actual = await vi.importActual<typeof import('../../src/features/projects/projectSort')>(
      '../../src/features/projects/projectSort',
    )
    vi.mocked(orderProjects).mockImplementationOnce((projects) =>
      actual.orderProjects(projects).map((project) => ({ ...project, featuredOrder: undefined })),
    )

    const { wrapper, titles } = await projectsPage()
    expect(titles()).toHaveLength(4)
    expect(wrapper.get('.project-count').text()).toBe('4 projects')
    expect(wrapper.get('[aria-current="page"]').text()).toBe('Grid')
  })
})

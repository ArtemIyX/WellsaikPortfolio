import { createApp, nextTick } from 'vue'
import { createPinia, disposePinia } from 'pinia'
import { createMemoryHistory } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useNavigation } from '../../src/app/navigation'
import {
  normalizeView,
  readNavigationSession,
  rememberSnapshot,
  visitTab,
  type ScrollSnapshot,
  type SessionTab,
} from '../../src/app/navigation/session'
import { createPortfolioRouter } from '../../src/router'
import { parseExplorerLayout, parseProjectMode, serializeProjectMode } from '../../src/router/project-query'
import {
  documentKey,
  routeForProject,
  routeForStudio,
  routeForWorkspace,
} from '../../src/router/routes'

const renderer = { kind: 'project', id: 'fixture-renderer' } as const
const studio = { kind: 'studio', id: 'fixture-studio' } as const
const base = '/portfolio-engine/'
const cleanup: Array<() => void> = []

afterEach(() => {
  cleanup
    .splice(0)
    .reverse()
    .forEach((stop) => stop())
  sessionStorage.clear()
  document.body.replaceChildren()
})

function createTestRouter() {
  const history = createMemoryHistory(base)
  cleanup.push(() => history.destroy())
  return createPortfolioRouter(history)
}

async function setup(path: string) {
  const router = createTestRouter()
  await router.push(path)
  const pinia = createPinia()
  const app = createApp({}).use(router).use(pinia)
  const navigation = app.runWithContext(() => useNavigation())
  cleanup.push(() => disposePinia(pinia))

  const main = document.createElement('main')
  main.style.overflowY = 'auto'
  const heading = document.createElement('h1')
  heading.textContent = 'Current view'
  main.append(heading)
  const result = document.createElement('button')
  result.dataset.focusKey = 'project:fixture-renderer'
  result.textContent = 'View project'
  main.append(result)
  document.body.append(main)
  navigation.setScroller(main)
  cleanup.push(navigation.start())
  await nextTick()
  await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
  return { router, navigation, main, heading, result }
}

describe('project URL state', () => {
  it('keeps only a supported singleton view and omits the default', () => {
    expect(serializeProjectMode(parseProjectMode({
      view: 'explorer',
      tech: 'cpp',
      sort: 'recent',
    }))).toEqual({ view: 'explorer' })
    expect(serializeProjectMode(parseProjectMode({ view: 'graph' }))).toEqual({})
    expect(serializeProjectMode(parseProjectMode({ view: ['showcase', 'explorer'] }))).toEqual({})
  })
})


describe('Explorer layout URL state', () => {
  it('only serializes Grid with a supported Explorer view', async () => {
    const router = createTestRouter()
    await router.push('/projects/?view=explorer&layout=grid&tech=cpp')
    expect(router.currentRoute.value.fullPath).toBe('/projects/?view=explorer&layout=grid')
    await router.push('/projects/?layout=grid')
    expect(router.currentRoute.value.fullPath).toBe('/projects/')
    await router.push('/projects/?view=explorer&layout=grid&layout=list')
    expect(router.currentRoute.value.fullPath).toBe('/projects/?view=explorer')
    expect(parseExplorerLayout(router.currentRoute.value.query)).toBe('list')
  })
})

describe('route entry', () => {
  it('uses clean canonical paths and nested repo-base hrefs', async () => {
    const router = createTestRouter()
    expect(router.resolve(routeForProject(renderer.id)).href).toBe(
      base + 'projects/fixture-renderer/',
    )
    expect(router.resolve(routeForStudio(studio.id)).href).toBe(
      base + 'career/studios/fixture-studio/',
    )
    expect(router.resolve(routeForWorkspace('overview')).href).toBe(base)
    await router.push('/Projects?view=graph&tech=cpp&tech=cpp&tech=unknown&q=old&sort=recent&tracking=discard')
    expect(router.currentRoute.value.fullPath).toBe('/projects/')
    expect(router.currentRoute.value.meta.workspace).toBe('projects')
    await router.push('/career/studios/fixture-studio')
    expect(router.currentRoute.value.path).toBe('/career/studios/fixture-studio/')
    expect(router.currentRoute.value.meta.workspace).toBe('career')
    expect(document.title).toContain('Fixture studio')
  })

  it('rejects unknown documents at their direct URLs', async () => {
    const router = createTestRouter()
    for (const path of [
      '/projects/nonexistent/',
      '/career/studios/nonexistent/',
      '/unrecognized/path/',
    ]) {
      await router.push(path)
      expect(router.currentRoute.value.path).toBe(path)
      expect(router.currentRoute.value.name).toBe('not-found')
    }
  })
})

describe('tab and scroll session', () => {
  it('preserves tab order, deduplicates and evicts the least recently visited inactive entry', () => {
    let tabs: SessionTab[] = []
    for (let index = 0; index < 8; index += 1) {
      tabs = visitTab(tabs, { kind: 'project', id: 'test-' + index }, index)
    }
    tabs = visitTab(tabs, { kind: 'project', id: 'test-0' }, 8)
    tabs = visitTab(tabs, studio, 9)
    expect(tabs.map(({ document }) => documentKey(document))).toEqual([
      'project:test-0',
      'project:test-2',
      'project:test-3',
      'project:test-4',
      'project:test-5',
      'project:test-6',
      'project:test-7',
      'studio:fixture-studio',
    ])
  })

  it('discards corrupted, stale, and oversized session fields', () => {
    expect(readNavigationSession('{oops', () => true)).toEqual({ tabs: [], snapshots: [] })
    expect(
      readNavigationSession('{"schemaVersion":2,"tabs":[],"snapshots":[]}', () => true),
    ).toEqual({
      tabs: [],
      snapshots: [],
    })
    const state = readNavigationSession(
      JSON.stringify({
        schemaVersion: 1,
        tabs: [
          { document: renderer, lastVisitedAt: 12 },
          { document: studio, lastVisitedAt: 11 },
          { document: { kind: 'project', id: 'https://example.test' }, lastVisitedAt: 10 },
        ],
        snapshots: [
          {
            entryKey: 'entry-one',
            routePath: '/projects/',
            scrollTop: 16,
            focusKey: 'project:fixture-renderer',
            view: { q: 'untrusted' },
          },
          { entryKey: 'entry-two', routePath: '/projects/', scrollTop: -1 },
          { entryKey: 'entry-three', routePath: '//example.test/', scrollTop: 0 },
        ],
      }),
      ({ id }) => id === renderer.id,
    )
    expect(state).toEqual({
      tabs: [{ document: renderer, lastVisitedAt: 12 }],
      snapshots: [
        {
          entryKey: 'entry-one',
          routePath: '/projects/',
          scrollTop: 16,
          focusKey: 'project:fixture-renderer',
          view: {},
        },
      ],
    })
  })

  it('ignores retired project controls and chart state when reading saved views', () => {
    expect(normalizeView({
      selectedRoleId: 'fixture-engineer',
      timeline: { zoom: 2, scrollLeft: 130 },
      graphViewport: { x: 120, y: -25, zoom: 1.5 },
      graphSelectedNodeId: 'project:fixture-renderer',
      projectFiltersOpen: true,
    })).toEqual({})
  })

  it('bounds snapshots to most recent entries', () => {
    let snapshots: ScrollSnapshot[] = []
    for (let index = 0; index < 31; index += 1) {
      snapshots = rememberSnapshot(snapshots, {
        entryKey: 'entry-' + index,
        routePath: '/projects/',
        scrollTop: index,
        view: {},
      })
    }
    expect(snapshots).toHaveLength(30)
    expect(snapshots[0]?.entryKey).toBe('entry-1')
  })

  it('preserves initial workspace focus and focuses the heading on a route transition', async () => {
    const { router, heading } = await setup('/')
    expect(document.activeElement).toBe(document.body)
    await router.push('/projects/')
    await vi.waitFor(() => expect(document.activeElement).toBe(heading))
  })

  it('focuses a direct document heading, uses a fresh fallback and preserves modified clicks', async () => {
    const { navigation, router, heading } = await setup('/projects/fixture-renderer/')
    expect(document.activeElement).toBe(heading)
    const link = navigation.returnLink(renderer)
    expect(router.resolve(link.to).fullPath).toBe('/projects/')
    const modifier = new MouseEvent('click', { button: 0, ctrlKey: true, cancelable: true })
    await link.onClick(modifier)
    expect(modifier.defaultPrevented).toBe(false)
    expect(router.currentRoute.value.name).toBe('project')
  })

  it('restores explicit return with the Explorer view, saved scroll and focus', async () => {
    const { navigation, router, main, result, heading } = await setup(
      '/projects/?view=explorer&tech=cpp',
    )
    main.scrollTop = 320
    result.focus()
    await navigation.openDocument(renderer)
    await vi.waitFor(() => expect(document.activeElement).toBe(heading))
    expect(main.scrollTop).toBe(0)
    const link = navigation.returnLink(renderer)
    expect(router.resolve(link.to).fullPath).toBe('/projects/?view=explorer')
    const event = new MouseEvent('click', { button: 0, cancelable: true })
    await link.onClick(event)
    expect(event.defaultPrevented).toBe(true)
    await vi.waitFor(() => expect(document.activeElement).toBe(result))
    expect(main.scrollTop).toBe(320)
  })

  it('returns a project opened from Career to the focused link and saved scroll position', async () => {
    const { navigation, router, main, result, heading } = await setup('/career/')
    main.scrollTop = 216
    result.focus()

    await navigation.openDocument(renderer)
    await vi.waitFor(() => expect(document.activeElement).toBe(heading))

    const link = navigation.returnLink(renderer)
    expect(link.workspace).toBe('career')
    expect(router.resolve(link.to).fullPath).toBe('/career/')
    await link.onClick(new MouseEvent('click', { button: 0, cancelable: true }))

    await vi.waitFor(() => expect(document.activeElement).toBe(result))
    expect(main.scrollTop).toBe(216)
  })

  it('waits for the matching document body before moving to a direct anchor', async () => {
    const { navigation, main } = await setup('/projects/fixture-renderer/#compiled-section')
    const target = document.createElement('h2')
    target.id = 'compiled-section'
    const scrollIntoView = vi.fn<() => void>()
    target.scrollIntoView = scrollIntoView
    main.append(target)

    navigation.projectRendered('/projects/other/')
    expect(scrollIntoView).not.toHaveBeenCalled()
    navigation.projectRendered('/projects/fixture-renderer/')
    await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1))
  })

  it('restores a revisited project snapshot after its document body renders', async () => {
    const { navigation, router, main, result } = await setup('/projects/fixture-renderer/')
    main.scrollTop = 320
    result.focus()

    await router.push('/projects/')
    await vi.waitFor(() => expect(main.scrollTop).toBe(0))
    router.back()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('project'))
    expect(main.scrollTop).toBe(0)
    navigation.projectRendered('/projects/fixture-renderer/')
    await vi.waitFor(() => expect(main.scrollTop).toBe(320))
    expect(document.activeElement).toBe(result)
  })

  it('keeps native history independent of open tabs', async () => {
    const { navigation, router } = await setup('/career/')
    await navigation.openDocument(studio)
    await navigation.openDocument(renderer)
    await navigation.closeDocument(documentKey(studio))
    expect(router.currentRoute.value.name).toBe('project')
    expect(navigation.tabs.map(({ key }) => key)).toEqual([documentKey(renderer)])
    router.back()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('studio'))
    expect(navigation.tabs.map(({ key }) => key)).toEqual([
      documentKey(renderer),
      documentKey(studio),
    ])
    router.forward()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('project'))
    await navigation.closeDocument(documentKey(renderer))
    expect(router.currentRoute.value.name).toBe('studio')
  })

  it('exposes genuine route pending and user retry after a load error', async () => {
    const { navigation, router } = await setup('/')
    let rejectLoad: (error: Error) => void = () => {}
    const wait = new Promise((_, reject) => {
      rejectLoad = reject
    })
    const stop = router.beforeResolve(async (to) => {
      if (to.name === 'contacts') await wait
    })
    const attempted = router.push('/contacts/')
    await vi.waitFor(() => expect(navigation.navigationPending).toBe(true))
    rejectLoad(new Error('Fixture route error'))
    await expect(attempted).rejects.toThrow('Fixture route error')
    expect(navigation.navigationPending).toBe(false)
    expect(navigation.navigationError).toBe(true)
    stop()
    await navigation.retryNavigation()
    expect(navigation.navigationError).toBe(false)
    expect(router.currentRoute.value.name).toBe('contacts')
  })
})

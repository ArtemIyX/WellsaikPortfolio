import { defineComponent, h } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { projectQueryMaxCodePoints } from '../../src/router/project-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  projectQueryDebounceMs,
  useProjectQuery,
} from '../../src/features/projects/useProjectQuery'

let wrapper: VueWrapper | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.useRealTimers()
})

async function setup(path = '/projects/') {
  const page = defineComponent(() => () => h('div'))
  const router = createRouter({
    history: createMemoryHistory('/portfolio-engine/'),
    routes: [
      { path: '/', name: 'overview', component: page },
      { path: '/projects/', name: 'projects', component: page },
    ],
  })
  await router.push('/')
  await router.push(path)
  let result: ReturnType<typeof useProjectQuery> | undefined
  wrapper = mount(
    defineComponent(() => {
      result = useProjectQuery()
      return () => h('main')
    }),
    { global: { plugins: [router] } },
  )
  if (!result) throw new Error('Expected Projects query state.')
  return { router, state: result }
}

function whenUrl(router: Router, path: string) {
  return new Promise<void>((resolve) => {
    const remove = router.afterEach((to, _from, failure) => {
      if (failure || to.fullPath !== path) return
      remove()
      resolve()
    })
  })
}

function signal() {
  let trigger: () => void = () => {}
  const wait = new Promise<void>((resolve) => {
    trigger = resolve
  })
  return { wait, trigger }
}

describe('Projects URL controls', () => {
  it('keeps draft typing local, debounces replace, and retains native Back', async () => {
    vi.useFakeTimers()
    const { router, state } = await setup('/projects/?view=explorer')
    const committed = whenUrl(router, '/projects/?view=explorer&q=render')
    state.setText('re')
    await vi.advanceTimersByTimeAsync(projectQueryDebounceMs - 1)
    expect(state.draftQuery.value).toBe('re')
    expect(state.filters.value.query).toBe('')
    state.setText('render')
    await vi.advanceTimersByTimeAsync(projectQueryDebounceMs)
    await committed
    expect(state.filters.value.query).toBe('render')
    expect(state.results.value.count).toBeGreaterThan(0)

    const back = whenUrl(router, '/')
    router.back()
    await back
    expect(state.draftQuery.value).toBe('')
  })

  it.each([
    { label: 'ASCII', repeated: 'a', tail: 'é' },
    { label: 'astral Unicode', repeated: '𐐷', tail: '界' },
  ])(
    'caps the visible $label draft and committed URL to the same Unicode limit',
    async ({ repeated, tail }) => {
      vi.useFakeTimers()
      const { router, state } = await setup()
      const accepted = ' ' + repeated.repeat(projectQueryMaxCodePoints - 1)
      const query = accepted.trim()
      const location = router.resolve({ name: 'projects', query: { q: query } }).fullPath
      const saved = whenUrl(router, location)

      state.setText(accepted + tail + repeated)
      expect(state.draftQuery.value).toBe(accepted)
      expect(Array.from(state.draftQuery.value)).toHaveLength(projectQueryMaxCodePoints)
      expect(state.filters.value.query).toBe('')

      await vi.advanceTimersByTimeAsync(projectQueryDebounceMs)
      await saved
      expect(router.currentRoute.value.query.q).toBe(query)
      expect(state.filters.value.query).toBe(query)
      expect(state.draftQuery.value).toBe(accepted)
    },
  )

  it('carries a pending draft into explicit facet and sort pushes, preserving the anchor', async () => {
    vi.useFakeTimers()
    const { router, state } = await setup('/projects/?view=explorer#filters')
    state.setText('render')
    await Promise.all([
      state.changeFilter('categoryIds', 'rendering'),
      state.changeFilter('technologyIds', 'cpp'),
    ])
    expect(router.currentRoute.value.fullPath).toBe(
      '/projects/?view=explorer&category=rendering&tech=cpp&q=render#filters',
    )
    await state.setSort('recent')
    expect(state.filters.value.sort).toBe('recent')
    await vi.advanceTimersByTimeAsync(projectQueryDebounceMs)
    expect(router.currentRoute.value.query).toMatchObject({ q: 'render', sort: 'recent' })

    const to = whenUrl(
      router,
      '/projects/?view=explorer&category=rendering&tech=cpp&q=render#filters',
    )
    router.back()
    await to
    expect(state.filters.value.sort).toBe('featured')
    expect(state.draftQuery.value).toBe('render')
  })

  it('shares pending text through mode links and clears dimensions while preserving view and sort', async () => {
    vi.useFakeTimers()
    const { router, state } = await setup('/projects/?tech=cpp&sort=recent')
    state.setText('render')
    await router.push(state.modeLocation('explorer'))
    expect(router.currentRoute.value.fullPath).toBe(
      '/projects/?view=explorer&tech=cpp&sort=recent&q=render',
    )
    await state.clear()
    expect(router.currentRoute.value.fullPath).toBe('/projects/?view=explorer&sort=recent')
    expect(state.draftQuery.value).toBe('')
    await vi.advanceTimersByTimeAsync(projectQueryDebounceMs)
    expect(router.currentRoute.value.query.q).toBeUndefined()
  })

  it('cancels a stale draft when native Back visits the prior Projects filter entry', async () => {
    vi.useFakeTimers()
    const { router, state } = await setup('/projects/?q=original')
    await state.changeFilter('technologyIds', 'cpp')
    state.setText('abandoned')
    const back = whenUrl(router, '/projects/?q=original')
    router.back()
    await back
    await vi.advanceTimersByTimeAsync(projectQueryDebounceMs)
    expect(router.currentRoute.value.fullPath).toBe('/projects/?q=original')
    expect(state.draftQuery.value).toBe('original')
  })

  it('preserves a newer draft while an earlier text replace finishes', async () => {
    vi.useFakeTimers()
    const { router, state } = await setup()
    const arrived = signal()
    const release = signal()
    const stop = router.beforeResolve(async (to) => {
      if (to.query.q === 'first') {
        arrived.trigger()
        await release.wait
      }
    })
    try {
      state.setText('first')
      await vi.advanceTimersByTimeAsync(projectQueryDebounceMs)
      await arrived.wait
      state.setText('newer')
      const firstUrl = whenUrl(router, '/projects/?q=first')
      release.trigger()
      await firstUrl
      expect(state.draftQuery.value).toBe('newer')

      const latest = whenUrl(router, '/projects/?q=newer')
      await vi.advanceTimersByTimeAsync(projectQueryDebounceMs)
      await latest
      expect(state.filters.value.query).toBe('newer')
    } finally {
      stop()
    }
  })

  it('cancels pending text before a slow navigation to a different workspace completes', async () => {
    vi.useFakeTimers()
    const { router, state } = await setup()
    const arrived = signal()
    const release = signal()
    const stop = router.beforeResolve(async (to) => {
      if (to.name === 'overview') {
        arrived.trigger()
        await release.wait
      }
    })
    try {
      state.setText('should-not-be-saved')
      const leaving = router.push('/')
      await arrived.wait
      await vi.advanceTimersByTimeAsync(projectQueryDebounceMs)
      expect(router.currentRoute.value.query.q).toBeUndefined()
      release.trigger()
      await leaving
      expect(router.currentRoute.value.name).toBe('overview')
    } finally {
      stop()
    }
  })
})

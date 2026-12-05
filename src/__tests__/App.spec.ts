import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '../App.vue'
import { createPortfolioRouter } from '../router'

describe('App', () => {
  it('mounts a single workspace landmark with persistent navigation', async () => {
    const router = createPortfolioRouter(createMemoryHistory())
    await router.push('/')
    const wrapper = mount(App, {
      global: { plugins: [createPinia(), router] },
    })

    expect(wrapper.findAll('main')).toHaveLength(1)
    expect(wrapper.get('h1').text()).toBe('Fixture Portfolio')
    const workspaces = wrapper.get('nav[aria-label="Workspaces"]')
    expect(workspaces.findAll('a')).toHaveLength(5)
    expect(workspaces.get('a[aria-current="page"]').text()).toBe('Overview')

    await router.push('/career/')

    expect(wrapper.get('h1').text()).toBe('Career')
    expect(workspaces.get('a[aria-current="page"]').text()).toBe('Career')
    wrapper.unmount()
  })
})

import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, disposePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { LoadedProject } from '../../src/domain/content/document-types'
import { projectRepository } from '../../src/domain/content/project-repository'
import * as selectors from '../../src/domain/content/selectors'
import type { Project } from '../../src/domain/content/schema'
import ProjectDetailPage from '../../src/views/ProjectDetailPage.vue'

const project: Project = {
  schemaVersion: 1,
  id: 'fixture-visualizer',
  title: 'Fixture visualizer',
  summary: 'A project with a delayed technical presentation.',
  kind: 'application',
  disclosure: 'public',
  categoryIds: ['tools'],
  technologyIds: [],
  detailLayout: 'technical',
  presentation: { kind: 'custom', key: 'fixture-visualizer/presentation' },
}

async function mountPendingProject() {
  const summary = selectors.getProjectSummary(project.id)
  if (!summary) throw new Error('Missing fixture project summary')
  vi.spyOn(selectors, 'getProjectSummary').mockReturnValue({ ...summary, detailLayout: 'technical' })
  let resolve: (detail: LoadedProject) => void = () => {}
  const pending = new Promise<LoadedProject>((complete) => { resolve = complete })
  vi.spyOn(projectRepository, 'load').mockReturnValue(pending)

  const target = document.createElement('a')
  target.textContent = 'Overview'
  target.href = '/'
  document.body.append(target)
  const history = createMemoryHistory()
  const router = createRouter({
    history,
    routes: [{ path: '/projects/:projectId/', name: 'project', component: ProjectDetailPage }],
  })
  await router.push('/projects/fixture-visualizer/')
  const pinia = createPinia()
  const page = mount(ProjectDetailPage, {
    attachTo: document.body,
    global: { plugins: [router, pinia] },
  })
  return {
    page,
    target,
    async finish() {
      resolve({
        project,
        documents: { markdown: {}, snippets: {} },
        presentation: defineComponent({
          render: () => h('h1', { 'data-presentation-heading': '' }, project.title),
        }),
      })
      await flushPromises()
    },
    cleanup() {
      page.unmount()
      disposePinia(pinia)
      history.destroy()
      target.remove()
    },
  }
}

afterEach(() => vi.restoreAllMocks())

describe('technical project heading focus', () => {
  it.each([false, true])('preserves expected focus with a user focus move of %s', async (movesFocus) => {
    const { page, target, finish, cleanup } = await mountPendingProject()
    try {
      const temporary = page.get('h1').element
      temporary.focus()
      expect(document.activeElement).toBe(temporary)
      if (movesFocus) target.focus()

      await finish()

      const finalHeading = page.get('[data-presentation-heading]').element
      expect(temporary.isConnected).toBe(false)
      expect(page.findAll('h1')).toHaveLength(1)
      expect(document.activeElement).toBe(movesFocus ? target : finalHeading)
    } finally {
      cleanup()
    }
  })
})

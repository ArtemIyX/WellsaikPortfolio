import {
  onScopeDispose,
  shallowReadonly,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import type { LoadedProject } from '@/domain/content/document-types'
import { projectRepository, type ProjectRepository } from '@/domain/content/project-repository'

type DetailState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; detail: LoadedProject }
  | { status: 'error' }

export function useProjectDetail(
  projectId: MaybeRefOrGetter<string | undefined>,
  repository: Pick<ProjectRepository, 'load'> = projectRepository,
) {
  const state = shallowRef<DetailState>({ status: 'idle' })
  let generation = 0

  async function load() {
    const id = toValue(projectId)
    const request = ++generation
    if (!id) {
      state.value = { status: 'idle' }
      return
    }

    state.value = { status: 'loading' }
    try {
      const detail = await repository.load(id)
      if (request === generation) state.value = { status: 'ready', detail }
    } catch {
      if (request === generation) state.value = { status: 'error' }
    }
  }

  watch(() => toValue(projectId), load, { flush: 'sync', immediate: true })
  onScopeDispose(() => {
    generation += 1
  })
  return { state: shallowReadonly(state), load }
}

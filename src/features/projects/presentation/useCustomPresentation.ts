import { onErrorCaptured, onScopeDispose, shallowRef, watch, type Component } from 'vue'

type PresentationState =
  | { kind: 'pending' }
  | { kind: 'ready'; component: Component }
  | { kind: 'error'; allowReload: boolean }

export const presentationTimeoutMs = 10_000

export function useCustomPresentation(
  getKey: () => string,
  getLoader: () => (key: string) => Promise<Component>,
) {
  const state = shallowRef<PresentationState>({ kind: 'pending' })
  let request = 0
  let attempts = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  function clearTimer() {
    clearTimeout(timer)
    timer = undefined
  }

  function fail() {
    request += 1
    clearTimer()
    state.value = { kind: 'error', allowReload: attempts > 1 }
  }

  function retry() {
    attempts += 1
    const current = ++request
    const key = getKey()
    const load = getLoader()
    clearTimer()
    state.value = { kind: 'pending' }
    timer = setTimeout(fail, presentationTimeoutMs)

    void Promise.resolve()
      .then(() => load(key))
      .then(
        (component) => {
          if (current !== request) return
          clearTimer()
          state.value = { kind: 'ready', component }
        },
        () => {
          if (current === request) fail()
        },
      )
  }

  watch([getKey, getLoader], () => {
    attempts = 0
    retry()
  }, { immediate: true })
  onErrorCaptured(() => {
    fail()
    return false
  })
  onScopeDispose(() => {
    request += 1
    clearTimer()
  })

  return { state, retry }
}

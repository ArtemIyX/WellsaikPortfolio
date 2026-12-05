import { inject, onScopeDispose, ref } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { trackActionNavigationKey } from './action-navigation'

const pendingDelayMs = 120

export function useActionNavigation() {
  const track = inject(trackActionNavigationKey, undefined)
  const pending = ref(false)
  let stopPending: (() => void) | undefined

  function activate(
    event: MouseEvent,
    target: RouteLocationRaw,
    navigate: (event: MouseEvent) => Promise<unknown>,
    showFeedback = true,
  ) {
    if (
      !showFeedback || event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.altKey || event.ctrlKey || event.shiftKey
    ) {
      void navigate(event)
      return
    }

    if (stopPending) {
      event.preventDefault()
      return
    }

    const navigation = navigate(event)
    if (!event.defaultPrevented) return

    const timer = setTimeout(() => { pending.value = true }, pendingDelayMs)
    const stop = () => {
      if (stopPending !== stop) return
      clearTimeout(timer)
      untrack?.()
      pending.value = false
      stopPending = undefined
    }
    stopPending = stop
    const untrack = track?.(target, stop)
    void navigation.then(stop, stop)
  }

  onScopeDispose(() => stopPending?.())

  return { activate, pending }
}

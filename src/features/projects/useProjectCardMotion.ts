import { onBeforeUnmount, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'

export function useProjectCardMotion() {
  const route = useRoute()
  const card = useTemplateRef<HTMLElement>('card')
  const face = useTemplateRef<HTMLElement>('face')
  const art = useTemplateRef<HTMLElement>('art')
  const title = useTemplateRef<HTMLElement>('title')
  const easing = 'cubic-bezier(.22,.74,.24,1)'
  const idle = new Map<HTMLElement, Animation>()
  const effects = new Set<Animation>()
  let reducedMotion: MediaQueryList | undefined
  let idleTimer: ReturnType<typeof setTimeout> | undefined
  let activating = false
  let disposed = false

  function motionAllowed() {
    if (typeof window.matchMedia !== 'function') return false
    reducedMotion ??= window.matchMedia('(prefers-reduced-motion: reduce)')
    return !reducedMotion.matches && typeof face.value?.animate === 'function'
  }

  function play(element: HTMLElement | null, frames: Keyframe[], duration: number) {
    const animation = element?.animate(frames, { duration, easing })
    if (!animation) return
    effects.add(animation)
    void animation.finished.then(
      () => effects.delete(animation),
      () => effects.delete(animation),
    )
    return animation
  }

  function stopIdle(glide: boolean) {
    clearTimeout(idleTimer)
    reducedMotion?.removeEventListener('change', stopMotion)
    for (const [layer, animation] of idle) {
      const current = glide ? getComputedStyle(layer).transform : 'none'
      animation.cancel()
      if (current !== 'none') play(layer, [{ transform: current }, { transform: 'none' }], 280)
    }
    idle.clear()
  }

  function stopMotion() {
    stopIdle(false)
    for (const animation of effects) animation.cancel()
  }

  function startIdle() {
    stopIdle(false)
    if (!motionAllowed() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    reducedMotion?.addEventListener('change', stopMotion)
    idleTimer = setTimeout(() => {
      if (!card.value?.matches(':hover') || card.value.matches(':active')) return
      const timing = { duration: 3350, iterations: Infinity, easing: 'ease-in-out' }
      if (art.value)
        idle.set(
          art.value,
          art.value.animate(
            [{ transform: 'scale(1)' }, { transform: 'scale(1.021)' }, { transform: 'scale(1)' }],
            timing,
          ),
        )
      if (title.value)
        idle.set(
          title.value,
          title.value.animate(
            [
              { transform: 'translateY(0)' },
              { transform: 'translateY(-.09rem)' },
              { transform: 'translateY(0)' },
            ],
            timing,
          ),
        )
    }, 440)
  }

  function leave() {
    stopIdle(motionAllowed())
  }

  function press(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || !motionAllowed()) return
    stopIdle(true)
  }

  function endPress() {
    if (!activating && card.value?.matches(':hover')) startIdle()
  }

  async function activate(event: MouseEvent, navigate: (event?: MouseEvent) => Promise<unknown>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return
    }
    if (!motionAllowed()) {
      await navigate(event)
      return
    }

    event.preventDefault()
    if (activating) return
    activating = true
    const origin = route.fullPath
    stopIdle(false)
    const motion = play(
      face.value,
      [
        { transform: 'scale(.976)' },
        { transform: 'scale(1.009)', offset: 0.62 },
        { transform: 'none' },
      ],
      210,
    )
    play(
      title.value,
      [
        { transform: 'translateY(.10rem) scale(.98)' },
        { transform: 'translateY(-.06rem)', offset: 0.62 },
        { transform: 'none' },
      ],
      210,
    )
    if (motion) await Promise.allSettled([motion.finished])
    if (!disposed) {
      activating = false
      if (route.fullPath === origin) await navigate()
    }
  }

  onBeforeUnmount(() => {
    disposed = true
    stopMotion()
  })

  return { startIdle, leave, press, endPress, activate }
}

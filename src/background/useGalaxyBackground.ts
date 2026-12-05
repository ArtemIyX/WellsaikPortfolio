import { onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import { GalaxyController, type GalaxyState } from './GalaxyController'
import { galaxySeed } from './renderer/particles'

interface GalaxyBackgroundOptions {
  host: Readonly<Ref<HTMLDivElement | null>>
  canvas: Readonly<Ref<HTMLCanvasElement | null>>
  exposure: () => number
  onStateChange: (value: Readonly<GalaxyState>) => void
}

export function useGalaxyBackground(options: GalaxyBackgroundOptions) {
  const state = shallowRef<Readonly<GalaxyState>>()
  const canvasKey = ref(0)
  let controller: GalaxyController | undefined

  onMounted(() => {
    const host = options.host.value
    const canvas = options.canvas.value
    if (!host || !canvas) return

    controller = new GalaxyController({
      host,
      canvas,
      seed: galaxySeed,
      initialExposure: options.exposure(),
      onStateChange: (next) => {
        state.value = next
        options.onStateChange(next)
      },
      onCanvasInvalidated: () => canvasKey.value++,
    })
    controller.start()
  })

  watch(options.exposure, (exposure) => controller?.setExposure(exposure))

  function setPaused(paused: boolean) {
    controller?.setPaused(paused)
  }

  onBeforeUnmount(() => {
    controller?.dispose()
    controller = undefined
  })

  return { state, canvasKey, setPaused }
}

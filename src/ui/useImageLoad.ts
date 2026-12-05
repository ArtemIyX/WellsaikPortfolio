import { ref, watch, type Ref } from 'vue'

type ImageState = 'pending' | 'loaded' | 'failed'

export function useImageLoad(
  src: () => string,
  image: Readonly<Ref<HTMLImageElement | null>>,
) {
  const state = ref<ImageState>('pending')
  watch(src, () => { state.value = 'pending' }, { flush: 'sync' })
  watch(image, (node) => {
    if (node?.complete) state.value = node.naturalWidth > 0 ? 'loaded' : 'failed'
  }, { flush: 'post' })

  function settle(event: Event, result: 'loaded' | 'failed') {
    if (event.currentTarget === image.value) state.value = result
  }

  return { state, settle }
}

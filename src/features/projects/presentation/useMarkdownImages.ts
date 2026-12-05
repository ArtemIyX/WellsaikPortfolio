import { watch, type Ref } from 'vue'

function settleImage(image: HTMLImageElement, failed: boolean) {
  const frame = image.parentElement
  if (!frame?.matches('.markdown-image-frame[aria-busy="true"]')) return

  frame.removeAttribute('aria-busy')
  const status = frame.querySelector<HTMLElement>('.markdown-image-status')
  if (status && failed) status.hidden = false
}

export function useMarkdownImages(
  prose: Readonly<Ref<HTMLDivElement | null>>,
  getHtml: () => string,
) {
  watch([prose, getHtml], ([element]) => {
    for (const image of element?.querySelectorAll<HTMLImageElement>('.markdown-image-frame > img') ?? []) {
      if (image.complete) settleImage(image, image.naturalWidth === 0)
    }
  }, { flush: 'post' })

  function settleImageEvent(event: Event) {
    if (event.target instanceof HTMLImageElement) {
      settleImage(event.target, event.type === 'error')
    }
  }

  return { settleImageEvent }
}

import { onMounted, onUnmounted, type Ref } from 'vue'

const entrySelector = '[data-entry-reveal]'

export function useEntryReveal(root: Readonly<Ref<HTMLElement | null>>) {
  let observer: IntersectionObserver | undefined

  function showImmediately(item: HTMLElement) {
    observer?.unobserve(item)
    item.removeAttribute('data-entry-reveal')
    item.style.removeProperty('--entry-reveal-delay')
  }

  function revealFocusedEntry(event: FocusEvent) {
    if (!(event.target instanceof Element)) return
    const item = event.target.closest<HTMLElement>(entrySelector)
    if (item) showImmediately(item)
  }

  function finishReveal() {
    observer?.disconnect()
    observer = undefined
    root.value?.querySelectorAll<HTMLElement>(entrySelector).forEach(showImmediately)
  }

  onMounted(() => {
    const content = root.value
    if (
      !content ||
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) return

    observer = new IntersectionObserver((entries, observer) => {
      let order = 0
      for (const entry of entries) {
        const item = entry.target
        if (!(item instanceof HTMLElement) || item.dataset.entryReveal !== 'waiting') continue
        if (entry.isIntersecting) {
          item.style.setProperty('--entry-reveal-delay', `${order++ * 80 + 65}ms`)
          item.dataset.entryReveal = 'appearing'
          observer.unobserve(item)
        } else if (entry.rootBounds && entry.boundingClientRect.bottom <= entry.rootBounds.top) {
          showImmediately(item)
        }
      }
    })

    for (const item of content.querySelectorAll<HTMLElement>(entrySelector)) {
      item.dataset.entryReveal = 'waiting'
      observer.observe(item)
    }
  })

  onUnmounted(() => observer?.disconnect())
  return { revealFocusedEntry, finishReveal }
}

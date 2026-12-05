import { computed, nextTick, onScopeDispose, ref, watch, type Ref } from 'vue'
import { clampTimelineZoom, timelineMaxZoom, timelineMinZoom } from './timelineMath'

export interface TimelineViewport {
  zoom: number
  scrollLeft: number
}

const zoomFactor = 1.5

function sameViewport(left: TimelineViewport, right: TimelineViewport | undefined) {
  return right && left.zoom === right.zoom && Math.abs(left.scrollLeft - right.scrollLeft) < 0.5
}

function scrollLimit(element: HTMLElement) {
  return Math.max(0, element.scrollWidth - element.clientWidth)
}

function boundedScroll(element: HTMLElement, value: number) {
  return Math.min(scrollLimit(element), Number.isFinite(value) ? Math.max(0, value) : 0)
}

export function useTimelineViewport(
  scroller: Readonly<Ref<HTMLDivElement | null>>,
  getSaved: () => TimelineViewport | undefined,
  onChange: (viewport: TimelineViewport) => void,
) {
  const zoom = ref(timelineMinZoom)
  const width = ref(0)
  const rootFontSize = ref(16)
  const visibleTickCount = computed(() => Math.max(2, Math.floor(width.value / (rootFontSize.value * 5))))
  let positionVersion = 0
  let moving: number | undefined
  let lastReported: TimelineViewport | undefined

  function current(element: HTMLDivElement): TimelineViewport {
    return { zoom: zoom.value, scrollLeft: boundedScroll(element, element.scrollLeft) }
  }

  function publish() {
    const element = scroller.value
    if (!element || moving !== undefined) return
    const next = current(element)
    if (sameViewport(next, lastReported)) return
    lastReported = next
    onChange(next)
  }

  async function move(
    nextZoom: number,
    position: (element: HTMLDivElement) => number,
    announce: boolean,
  ) {
    const version = ++positionVersion
    moving = version
    zoom.value = nextZoom
    await nextTick()

    const element = scroller.value
    if (moving !== version) return
    if (element) {
      element.scrollLeft = boundedScroll(element, position(element))
      if (!announce) lastReported = current(element)
    }
    moving = undefined
    if (announce) publish()
  }

  watch(
    [scroller, () => getSaved()?.zoom, () => getSaved()?.scrollLeft],
    ([element, savedZoom, savedScroll]) => {
      if (!element) return
      const next = {
        zoom: clampTimelineZoom(savedZoom ?? timelineMinZoom),
        scrollLeft: savedScroll ?? 0,
      }
      if (moving === undefined && sameViewport(next, current(element))) {
        lastReported = current(element)
        return
      }
      void move(next.zoom, () => next.scrollLeft, false)
    },
    { flush: 'post', immediate: true },
  )

  watch(scroller, (element, _, cleanup) => {
    if (!element) return
    const measure = () => {
      width.value = element.clientWidth
      const size = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
      if (Number.isFinite(size) && size > 0) rootFontSize.value = size
    }
    measure()
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(measure)
      observer.observe(element)
      cleanup(() => observer.disconnect())
    } else {
      window.addEventListener('resize', measure)
      cleanup(() => window.removeEventListener('resize', measure))
    }
  }, { flush: 'post' })

  onScopeDispose(() => { moving = undefined })

  function changeZoom(direction: -1 | 1) {
    const element = scroller.value
    if (!element) return
    const next = clampTimelineZoom(direction === 1 ? zoom.value * zoomFactor : zoom.value / zoomFactor)
    if (next === zoom.value) return

    const center = element.scrollWidth > 0
      ? (element.scrollLeft + element.clientWidth / 2) / element.scrollWidth
      : 0.5
    void move(next, (updated) => updated.scrollWidth * center - updated.clientWidth / 2, true)
  }

  function fit() {
    if (zoom.value === timelineMinZoom && scroller.value?.scrollLeft === 0) return
    void move(timelineMinZoom, () => 0, true)
  }

  function pan(event: KeyboardEvent) {
    const element = scroller.value
    if (
      !element || event.target !== element || scrollLimit(element) === 0 ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
    ) return

    const step = element.clientWidth / 4
    let next: number
    switch (event.key) {
      case 'ArrowLeft':
        next = element.scrollLeft - step
        break
      case 'ArrowRight':
        next = element.scrollLeft + step
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = scrollLimit(element)
        break
      default:
        return
    }
    event.preventDefault()
    element.scrollLeft = boundedScroll(element, next)
    publish()
  }

  return {
    zoom,
    canZoomIn: computed(() => zoom.value < timelineMaxZoom),
    canZoomOut: computed(() => zoom.value > timelineMinZoom),
    visibleTickCount,
    width,
    rootFontSize,
    publish,
    changeZoom,
    fit,
    pan,
  }
}

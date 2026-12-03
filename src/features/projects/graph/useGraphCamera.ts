import { computed, nextTick, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import type { MouseTouchEvent, VueFlowInstance } from '@xyflow/vue'
import { useNavigation } from '@/app/navigation'
import type { PortfolioFlowEdge, PortfolioFlowNode } from './graphCanvasModel'
import type { GraphNode } from './graphTypes'
import {
  fittedGraphCamera,
  graphDetailLevel,
  graphMaxZoom,
  graphMinZoom,
  sameGraphCamera,
  type GraphCamera,
} from './graphPresentation'

type FlowInstance = VueFlowInstance<PortfolioFlowNode, PortfolioFlowEdge>
type GestureFrame = { event: MouseTouchEvent | null; viewport: GraphCamera }

const defaultCamera: GraphCamera = { x: 0, y: 0, zoom: 1 }

export function useGraphCamera(
  region: Readonly<Ref<HTMLDivElement | null>>,
  graphNodes: () => readonly GraphNode[],
) {
  const route = useRoute()
  const navigation = useNavigation()
  const flow = shallowRef<FlowInstance>()
  const initialCamera = navigation.viewState.graphViewport ?? defaultCamera
  const camera = shallowRef(initialCamera)
  const detail = ref(graphDetailLevel(initialCamera.zoom))
  const minimumZoom = ref(Math.min(graphMinZoom, initialCamera.zoom))
  const cameraReady = ref(false)
  let alive = true
  let motionVersion = 0
  let programmaticMotion: number | undefined
  let gesturePath: string | undefined

  function graphIsActive(path = route.fullPath) {
    return alive && route.name === 'projects' && route.query.view === 'graph' && route.fullPath === path
  }

  function updateCamera(next: GraphCamera) {
    if (!graphIsActive()) return
    camera.value = next
    detail.value = graphDetailLevel(next.zoom, detail.value)
  }

  function saveCamera(next: GraphCamera, path: string) {
    if (!graphIsActive(path)) return
    const saved = navigation.viewState.graphViewport
    if (!saved || !sameGraphCamera(saved, next)) {
      navigation.setViewState({ ...navigation.viewState, graphViewport: next })
    }
  }

  async function setCamera(next: GraphCamera, persist = true) {
    const current = flow.value
    if (!current || !graphIsActive()) return

    const path = route.fullPath
    const change = ++motionVersion
    programmaticMotion = change
    gesturePath = undefined
    minimumZoom.value = Math.min(minimumZoom.value, next.zoom)

    try {
      await nextTick()
      if (change !== programmaticMotion || current !== flow.value || !graphIsActive(path)) return
      await current.setViewport(next, { duration: 0 })
      if (change !== programmaticMotion || current !== flow.value || !graphIsActive(path)) return
      const applied = current.getViewport()
      updateCamera(applied)
      if (persist) saveCamera(applied, path)
    } finally {
      if (programmaticMotion === change) programmaticMotion = undefined
    }
  }

  function fitAll() {
    const element = region.value
    if (!element) return
    const fitted = fittedGraphCamera(graphNodes(), element.clientWidth, element.clientHeight)
    if (fitted) return setCamera(fitted)
  }

  async function initialize(instance: FlowInstance) {
    flow.value = instance
    cameraReady.value = false
    const saved = navigation.viewState.graphViewport
    if (saved) await setCamera(saved, false)
    else await fitAll()
    if (flow.value === instance && graphIsActive()) {
      updateCamera(instance.getViewport())
      cameraReady.value = true
    }
  }

  watch(() => navigation.viewState.graphViewport, (saved) => {
    if (!saved || !flow.value || !cameraReady.value || !graphIsActive()) return
    if (!sameGraphCamera(saved, flow.value.getViewport())) void setCamera(saved, false)
  }, { flush: 'post' })

  function moveStart({ event }: GestureFrame) {
    if (event && cameraReady.value && programmaticMotion === undefined && graphIsActive()) {
      gesturePath = route.fullPath
    }
  }

  function moveEnd({ event, viewport }: GestureFrame) {
    const path = gesturePath
    gesturePath = undefined
    if (path && event && programmaticMotion === undefined) saveCamera(viewport, path)
  }

  function preserveCamera() {
    if (flow.value && cameraReady.value && programmaticMotion === undefined) {
      saveCamera(flow.value.getViewport(), route.fullPath)
    }
  }

  function zoomBy(factor: number) {
    const element = region.value
    if (!element || !cameraReady.value) return
    const current = camera.value
    const zoom = Math.min(graphMaxZoom, Math.max(minimumZoom.value, current.zoom * factor))
    if (zoom === current.zoom) return
    const halfWidth = element.clientWidth / 2
    const halfHeight = element.clientHeight / 2
    const scale = zoom / current.zoom
    void setCamera({
      x: halfWidth + (current.x - halfWidth) * scale,
      y: halfHeight + (current.y - halfHeight) * scale,
      zoom,
    })
  }

  function pan(event: KeyboardEvent) {
    const element = region.value
    if (
      !element || event.target !== element || !cameraReady.value ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
    ) return
    const step = Math.min(element.clientWidth, element.clientHeight) * 0.17
    let x = camera.value.x
    let y = camera.value.y
    switch (event.key) {
      case 'ArrowLeft': x += step; break
      case 'ArrowRight': x -= step; break
      case 'ArrowUp': y += step; break
      case 'ArrowDown': y -= step; break
      default: return
    }
    event.preventDefault()
    void setCamera({ x, y, zoom: camera.value.zoom })
  }

  function keepNodeVisible(node: GraphNode, event: FocusEvent) {
    const element = region.value
    if (
      !element || !cameraReady.value || programmaticMotion !== undefined ||
      !(event.currentTarget instanceof HTMLElement)
    ) return
    const area = element.getBoundingClientRect()
    const item = event.currentTarget.getBoundingClientRect()
    if (area.left < item.right && area.right > item.left && area.top < item.bottom && area.bottom > item.top) return

    const zoom = camera.value.zoom
    void setCamera({
      x: element.clientWidth / 2 - (node.position.x + node.width / 2) * zoom,
      y: element.clientHeight / 2 - (node.position.y + node.height / 2) * zoom,
      zoom,
    })
  }

  onScopeDispose(() => {
    alive = false
    programmaticMotion = undefined
    flow.value = undefined
  })

  return {
    initialCamera,
    minimumZoom,
    detail,
    compactFontScale: computed(() => Math.min(3.25, Math.max(1, 0.62 / camera.value.zoom))),
    cameraReady,
    canZoomIn: computed(() => cameraReady.value && camera.value.zoom < graphMaxZoom),
    canZoomOut: computed(() => cameraReady.value && camera.value.zoom > minimumZoom.value),
    initialize,
    updateCamera,
    moveStart,
    moveEnd,
    preserveCamera,
    zoomBy,
    fitAll,
    pan,
    keepNodeVisible,
  }
}

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import ProjectRepositoryTitle from '@/features/projects/ProjectRepositoryTitle.vue'
import TechnicalProjectLayout from '@/features/projects/TechnicalProjectLayout.vue'

defineOptions({ name: 'NativeWebUnrealPresentation' })
defineProps<CustomPresentationProps>()

const facts = ['Unreal Engine', 'QuickJS', 'AffineUI', 'Win64', 'D3D11 / D3D12']
const paths = {
  d3d11: {
    label: 'D3D11',
    device: 'Unreal D3D11 device',
    producer: 'Renders the web UI using Unreal’s native D3D11 device.',
    presenter: 'Unreal D3D11',
    output: 'The presenter uses the surface from the same D3D11 device.',
    title: 'D3D11 · Native device',
    note: 'The producer uses Unreal’s D3D11 device directly.',
  },
  d3d12: {
    label: 'D3D12',
    device: 'Private D3D11 device',
    producer: 'Renders the web UI on a private D3D11 device on the same adapter.',
    presenter: 'Unreal D3D12',
    output: 'Unreal receives the shared surface for viewport or Slate presentation.',
    title: 'D3D12 · Shared texture',
    note: 'A same-adapter D3D11 producer shares the transfer texture with Unreal’s D3D12 side.',
  },
}
type RenderingPath = keyof typeof paths
const path = ref<RenderingPath>('d3d12')
const frame = useTemplateRef<HTMLElement>('frame')
const tracing = ref(false)

let preference: MediaQueryList | undefined
let observer: IntersectionObserver | undefined
let transition: ViewTransition | undefined
let animationFrame: number | undefined
let requestedPath: RenderingPath = path.value
let visible = false
let switching = false
let disposed = false

function syncTrace() {
  if (animationFrame !== undefined) window.cancelAnimationFrame(animationFrame)
  tracing.value = false
  if (disposed || !visible || switching || preference?.matches) return

  animationFrame = window.requestAnimationFrame(() => {
    animationFrame = window.requestAnimationFrame(() => {
      tracing.value = true
    })
  })
}

async function switchPath(next: RenderingPath) {
  requestedPath = next
  if (switching || path.value === next) return
  switching = true
  syncTrace()

  try {
    while (!disposed && requestedPath !== path.value) {
      const target = requestedPath
      if (preference?.matches || typeof document.startViewTransition !== 'function') {
        path.value = target
        continue
      }

      document.documentElement.setAttribute('data-native-web-transition', '')
      transition = document.startViewTransition(async () => {
        if (disposed) return
        path.value = target
        await nextTick()
      })
      try {
        await transition.finished
      } catch {
        if (!disposed) path.value = target
      } finally {
        transition = undefined
        document.documentElement.removeAttribute('data-native-web-transition')
      }
    }
  } finally {
    switching = false
    syncTrace()
  }
}

function handleMotionPreference() {
  if (preference?.matches) transition?.skipTransition()
  syncTrace()
}

onMounted(() => {
  preference = window.matchMedia('(prefers-reduced-motion: reduce)')
  preference.addEventListener('change', handleMotionPreference)
  if (frame.value && typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      ([entry]) => {
        visible = Boolean(entry?.isIntersecting)
        syncTrace()
      },
      { threshold: 0.1 },
    )
    observer.observe(frame.value)
  } else {
    visible = true
    syncTrace()
  }
})

onBeforeUnmount(() => {
  disposed = true
  observer?.disconnect()
  preference?.removeEventListener('change', handleMotionPreference)
  transition?.skipTransition()
  syncTrace()
})
</script>

<template>
  <TechnicalProjectLayout class="nw-page" :placeholder-color="project.placeholderColor">
    <header class="nw-hero">
      <div>
        <ProjectRepositoryTitle :project="project" />
        <p class="lede">
          Embed HTML, CSS, and JavaScript in an Unreal viewport. QuickJS runs the application code
          and AffineUI produces the rendered surface.
        </p>
        <ul class="facts" role="list">
          <li v-for="fact in facts" :key="fact">{{ fact }}</li>
        </ul>
      </div>
      <div class="placeholder hero-cover" aria-hidden="true" />
    </header>

    <section class="architecture" aria-labelledby="nw-frame-title">
      <header class="arch-head">
        <h2 id="nw-frame-title">How a web frame reaches Unreal</h2>
        <p>
          Switch rendering paths to see where the frame travels. D3D11 uses Unreal’s device
          directly. D3D12 adds a shared-texture handoff.
        </p>
      </header>

      <div ref="frame" class="frame">
        <div class="rhi-switch" role="group" aria-label="Rendering path">
          <button
            v-for="(renderer, key) in paths"
            :key="key"
            type="button"
            :aria-pressed="path === key"
            @click="switchPath(key)"
          >
            {{ renderer.label }}
          </button>
        </div>

        <ol class="flow" role="list" :data-path="path" :data-tracing="tracing || undefined">
          <li class="node input">
            <p class="label">Input</p>
            <h3>Web UI</h3>
            <ul class="chips" role="list">
              <li>HTML</li>
              <li>CSS</li>
              <li>JavaScript</li>
            </ul>
            <p>HTML defines the interface, CSS styles it, and JavaScript supplies behavior.</p>
          </li>
          <li class="node runtime">
            <p class="label">Game thread</p>
            <h3>QuickJS</h3>
            <p>
              Runs the view’s JavaScript. The local-player subsystem owns the view and delivers
              bridge messages here.
            </p>
          </li>
          <li class="node renderer">
            <p class="label">{{ paths[path].device }}</p>
            <h3>AffineUI</h3>
            <p>{{ paths[path].producer }}</p>
          </li>
          <li v-show="path === 'd3d12'" class="node transfer">
            <p class="label">Cross-device handoff</p>
            <h3>Shared texture</h3>
            <p>The BGRA8 transfer texture shares the rendered pixels with Unreal’s D3D12 side.</p>
          </li>
          <li class="node output">
            <p class="label">{{ paths[path].presenter }}</p>
            <h3>Present the surface</h3>
            <p>{{ paths[path].output }}</p>
          </li>
        </ol>

        <div class="route" aria-live="polite">
          <strong>{{ paths[path].title }}</strong>
          <p>{{ paths[path].note }}</p>
        </div>
      </div>
    </section>

    <section class="below" aria-label="Integration details">
      <article>
        <h3>One view per context</h3>
        <p>
          A local player can own multiple named views. A view can start from cooked app assets,
          packaged project files, or inline HTML and CSS.
        </p>
      </article>
      <article>
        <h3>Choose how it’s presented</h3>
        <p>
          Display the surface with GPU viewport composition, Slate, or a texture your own code
          presents. GPU viewport composition supports SDR and non-stereo output.
        </p>
      </article>
    </section>
  </TechnicalProjectLayout>
</template>

<style src="./presentation.css"></style>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import ProjectRepositoryTitle from '@/features/projects/ProjectRepositoryTitle.vue'
import TechnicalProjectLayout from '@/features/projects/TechnicalProjectLayout.vue'

defineOptions({ name: 'TextureResizerUnrealPresentation' })
defineProps<CustomPresentationProps>()

const facts = ['Unreal Engine 5.7', 'Texture2D', 'Source Mip Resizing', 'Batch Processing']
const sourceSize = 1024
const sizes = [512, 256, 128, 64] as const
const selectedSize = ref<(typeof sizes)[number]>(128)
const source = useTemplateRef<HTMLCanvasElement>('source')
const target = useTemplateRef<HTMLCanvasElement>('target')
const format = new Intl.NumberFormat('en')
let reducedMotion: MediaQueryList | undefined
let previewAnimation: Animation | undefined

function drawSource() {
  const context = source.value?.getContext('2d')
  if (!context) return

  const gradient = context.createLinearGradient(0, 0, sourceSize, sourceSize)
  gradient.addColorStop(0, '#1e3348')
  gradient.addColorStop(0.52, '#4b6c71')
  gradient.addColorStop(1, '#142333')
  context.fillStyle = gradient
  context.fillRect(0, 0, sourceSize, sourceSize)

  context.strokeStyle = '#bcd9dc65'
  for (let x = -sourceSize; x < sourceSize; x += 15) {
    context.lineWidth = x % 45 === 0 ? 2 : 1
    context.beginPath()
    context.moveTo(x, 0)
    context.lineTo(x + sourceSize, sourceSize)
    context.stroke()
  }

  context.strokeStyle = '#abcacb'
  for (const radius of [108, 164, 222, 279, 341]) {
    context.lineWidth = radius === 222 ? 11 : 4
    context.beginPath()
    context.arc(sourceSize / 2, sourceSize / 2, radius, 0, Math.PI * 2)
    context.stroke()
  }

  context.fillStyle = '#1a3046'
  context.fillRect(312, 460, 400, 104)
  context.strokeStyle = '#cfdbbd'
  context.lineWidth = 6
  context.strokeRect(312, 460, 400, 104)
  context.fillStyle = '#cfdbbd'
  for (let x = 349; x < 684; x += 17) {
    context.fillRect(x, 481, (x % 3) + 3, 62)
  }
}

function drawTarget() {
  const context = target.value?.getContext('2d')
  if (!context || !source.value) return

  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.drawImage(source.value, 0, 0, selectedSize.value, selectedSize.value)
}

function stopPreviewMotion() {
  previewAnimation?.cancel()
  previewAnimation = undefined
}

function handleMotionPreference() {
  if (reducedMotion?.matches) stopPreviewMotion()
}

watch(
  selectedSize,
  () => {
    drawTarget()
    stopPreviewMotion()
    if (!reducedMotion?.matches) {
      previewAnimation = target.value?.animate(
        [
          { opacity: 0.63, scale: 0.985 },
          { opacity: 1, scale: 1 },
        ],
        { duration: 310, easing: 'cubic-bezier(.22,.75,.22,1)' },
      )
    }
  },
  { flush: 'post' },
)

onMounted(() => {
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  reducedMotion.addEventListener('change', handleMotionPreference)
  drawSource()
  drawTarget()
})

onBeforeUnmount(() => {
  reducedMotion?.removeEventListener('change', handleMotionPreference)
  stopPreviewMotion()
})
</script>

<template>
  <TechnicalProjectLayout class="texture-resizer" :placeholder-color="project.placeholderColor">
    <header class="hero">
      <div>
        <ProjectRepositoryTitle :project="project" />
        <p class="lede">
          Review a batch of Unreal textures, pick a target size, and resize the source data in place
          with validation and progress reporting.
        </p>
        <ul class="facts" role="list">
          <li v-for="fact in facts" :key="fact">{{ fact }}</li>
        </ul>
      </div>
      <div class="placeholder hero-cover" aria-hidden="true" />
    </header>

    <section class="walkthrough" aria-labelledby="resize-title">
      <header>
        <h2 id="resize-title">See what changes when you resize</h2>
        <p class="intro">
          Pick a target resolution. Both previews stay the same display size so you can compare how
          much fine detail survives the resample.
        </p>
      </header>

      <figure class="workbench">
        <div class="controls">
          <span id="target-size" class="controls-label">Target size</span>
          <div
            class="sizes"
            role="group"
            aria-labelledby="target-size"
            :style="{ '--selected-index': sizes.indexOf(selectedSize) }"
          >
            <button
              v-for="size in sizes"
              :key="size"
              type="button"
              :aria-pressed="selectedSize === size"
              :aria-label="size + ' by ' + size + ' pixels'"
              @click="selectedSize = size"
            >
              {{ size }}
            </button>
          </div>
        </div>

        <div class="comparison">
          <article class="pane">
            <header>
              <h3>Before</h3>
              <span class="resolution">{{ sourceSize }} × {{ sourceSize }}</span>
            </header>
            <div class="preview">
              <canvas
                ref="source"
                class="source-image"
                :width="sourceSize"
                :height="sourceSize"
                role="img"
                aria-label="Original illustrative texture with fine lines and rings"
              />
            </div>
          </article>
          <article class="pane">
            <header>
              <h3>After</h3>
              <span class="resolution">{{ selectedSize }} × {{ selectedSize }}</span>
            </header>
            <div class="preview">
              <canvas
                ref="target"
                class="resized-image"
                :width="selectedSize"
                :height="selectedSize"
                role="img"
                :aria-label="
                  'Illustrative texture resized to ' +
                  selectedSize +
                  ' by ' +
                  selectedSize +
                  ' pixels'
                "
              />
            </div>
          </article>
        </div>
        <p class="numbers" aria-live="polite">
          {{ format.format(sourceSize ** 2) }} → {{ format.format(selectedSize ** 2) }} pixels
        </p>
        <figcaption>
          This preview uses a sample texture and browser resampling. The plugin works on Unreal
          texture source data.
        </figcaption>
      </figure>
    </section>

    <section class="lower" aria-label="Editor workflow">
      <article>
        <h3>Validate the batch</h3>
        <p>Review square, power-of-two 2D textures and see which sources are valid for resizing.</p>
      </article>
      <article>
        <h3>Resize the source</h3>
        <p>
          Resample source mip 0, notify Unreal of the texture change, and mark the package dirty for
          saving.
        </p>
      </article>
      <article>
        <h3>Review the results</h3>
        <p>
          The editor processes textures incrementally and reports each result. Cancelling stops the
          remaining work.
        </p>
      </article>
    </section>
  </TechnicalProjectLayout>
</template>

<style scoped src="./presentation.css"></style>

<script setup lang="ts">
import { onMounted, ref, useTemplateRef, watch } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import ProjectRepositoryTitle from '@/features/projects/ProjectRepositoryTitle.vue'
import TechnicalProjectLayout from '@/features/projects/TechnicalProjectLayout.vue'

defineOptions({ name: 'TexturePackerUnrealPresentation' })
defineProps<CustomPresentationProps>()

const facts = ['Unreal Engine 5.7', 'RGB Masks', 'ORM', 'Batch Processing']
const channels = [
  { id: 'r', name: 'Occlusion', color: 'red' },
  { id: 'g', name: 'Roughness', color: 'green' },
  { id: 'b', name: 'Metallic', color: 'blue' },
] as const
const modes = [
  {
    id: 'rgb',
    label: 'RGB',
    action: 'Show packed RGB',
    caption: 'RGB composite · Occlusion, Roughness, Metallic',
  },
  { id: 'r', label: 'R', action: 'Isolate red', caption: 'Red channel · Occlusion' },
  { id: 'g', label: 'G', action: 'Isolate green', caption: 'Green channel · Roughness' },
  { id: 'b', label: 'B', action: 'Isolate blue', caption: 'Blue channel · Metallic' },
] as const

type PreviewMode = (typeof modes)[number]
const size = 128
const mode = ref<PreviewMode>(modes[0])
const inputs = useTemplateRef<HTMLCanvasElement[]>('inputs')
const output = useTemplateRef<HTMLCanvasElement>('output')

function makeSamples() {
  const values = {
    r: new Uint8ClampedArray(size * size),
    g: new Uint8ClampedArray(size * size),
    b: new Uint8ClampedArray(size * size),
  }

  for (let index = 0; index < size * size; index++) {
    const x = index % size
    const y = Math.floor(index / size)
    const seam = Math.min(x % 32, y % 32, 31 - (x % 32), 31 - (y % 32))
    const material = (Math.floor(x / 32) + Math.floor(y / 32)) % 2
    const plate = (x > 34 && x < 94 && y > 34 && y < 94) || (x + 2 * y) % 46 < 7
    values.r[index] = Math.min(235, 44 + seam * 27)
    values.g[index] = (material ? 180 : 72) + Math.round(30 * Math.sin((x + y) / 5))
    values.b[index] = plate ? 225 : 18
  }

  return values
}

let samples: ReturnType<typeof makeSamples> | undefined

function draw(canvas: HTMLCanvasElement, selected: PreviewMode['id'], grayscale = false) {
  const context = canvas.getContext('2d')
  if (!context || !samples) return

  const pixels = context.createImageData(size, size)
  const { r, g, b } = samples
  const all = selected === 'rgb'
  const source = selected === 'rgb' ? undefined : samples[selected]
  const red = grayscale ? source : all || selected === 'r' ? r : undefined
  const green = grayscale ? source : all || selected === 'g' ? g : undefined
  const blue = grayscale ? source : all || selected === 'b' ? b : undefined

  for (let index = 0; index < size * size; index++) {
    const offset = index * 4
    pixels.data[offset] = red?.[index] ?? 0
    pixels.data[offset + 1] = green?.[index] ?? 0
    pixels.data[offset + 2] = blue?.[index] ?? 0
    pixels.data[offset + 3] = 255
  }
  context.putImageData(pixels, 0, 0)
}

function drawOutput() {
  if (output.value) draw(output.value, mode.value.id)
}

onMounted(() => {
  samples = makeSamples()
  for (const canvas of inputs.value ?? []) {
    const channel = canvas.dataset.source
    if (channel === 'r' || channel === 'g' || channel === 'b') draw(canvas, channel, true)
  }
  drawOutput()
})

watch(mode, drawOutput)
</script>

<template>
  <TechnicalProjectLayout class="texture-packer" :placeholder-color="project.placeholderColor">
    <header class="hero">
      <div>
        <ProjectRepositoryTitle :project="project" />
        <p class="lede">
          Pack three grayscale maps into one RGB mask texture, or unpack channels into separate
          assets, directly in Unreal Editor.
        </p>
        <ul class="facts" role="list">
          <li v-for="fact in facts" :key="fact">{{ fact }}</li>
        </ul>
      </div>
      <div class="placeholder hero-cover" aria-hidden="true" />
    </header>

    <section class="walkthrough" aria-labelledby="packing-title">
      <header>
        <h2 id="packing-title">Three masks, one texture</h2>
        <p class="intro">
          In this ORM example, the packer reads each source’s red channel in linear space and
          assigns it to a channel in the packed texture.
        </p>
      </header>

      <figure class="workbench">
        <div class="mapping" :data-mode="mode.id">
          <ul class="inputs" aria-label="Source textures" role="list">
            <li
              v-for="channel in channels"
              :key="channel.id"
              class="channel"
              :class="'channel-' + channel.id"
            >
              <canvas
                ref="inputs"
                class="input-mask"
                :data-source="channel.id"
                :width="size"
                :height="size"
                aria-hidden="true"
              />
              <div>
                <h3>{{ channel.name }}</h3>
                <p>Source red → packed {{ channel.color }}</p>
              </div>
              <span class="route" aria-hidden="true">{{ channel.id.toUpperCase() }}</span>
            </li>
          </ul>

          <section class="packed" aria-labelledby="packed-title">
            <div class="packed-head">
              <h3 id="packed-title">Packed ORM</h3>
              <div class="tabs" role="group" aria-label="Preview channel">
                <button
                  v-for="view in modes"
                  :key="view.id"
                  type="button"
                  :aria-pressed="mode.id === view.id"
                  :aria-label="view.action"
                  @click="mode = view"
                >
                  {{ view.label }}
                </button>
              </div>
            </div>
            <div class="packed-view">
              <canvas
                ref="output"
                class="output-mask"
                :width="size"
                :height="size"
                role="img"
                :aria-label="mode.caption"
              />
            </div>
            <p class="output-caption" aria-live="polite">{{ mode.caption }}</p>
          </section>
        </div>
        <figcaption>
          Illustrative masks. The packed asset uses Masks compression with sRGB disabled.
        </figcaption>
      </figure>
    </section>

    <section class="lower" aria-label="Editor workflows">
      <article>
        <h3>Batch Pack</h3>
        <p>
          Group matching texture sets by filename and channel suffix. Review the proposed
          assignments before creating assets.
        </p>
      </article>
      <article>
        <h3>Unpack</h3>
        <p>
          Extract selected channels into separate textures. Choose names, texture groups, and
          optional alpha compression.
        </p>
      </article>
      <article>
        <h3>Cancel or undo</h3>
        <p>
          Cancelling stops the remaining batch. Use Unreal Editor’s undo if you want to remove
          assets already created.
        </p>
      </article>
    </section>
  </TechnicalProjectLayout>
</template>

<style scoped src="./presentation.css"></style>

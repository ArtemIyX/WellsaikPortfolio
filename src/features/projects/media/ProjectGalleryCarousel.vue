<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import type { projectImage } from './projectImage'

const props = defineProps<{ images: readonly NonNullable<ReturnType<typeof projectImage>>[] }>()
const index = defineModel<number>('index', { required: true })
const emit = defineEmits<{ zoom: [event: MouseEvent] }>()
const stage = useTemplateRef('stage')
const track = useTemplateRef('track')
const intro = ref(false)
const move = ref<{ target: number; direction: 1 | -1 }>()
const offsets = [-2, -1, 0, 1, 2]
const active = computed(() => props.images[index.value])
const hasNeighbors = computed(() => props.images.length > 1)
const slides = computed(() => (hasNeighbors.value ? offsets : [0]).map(offset => ({
  offset,
  image: props.images[offset === move.value?.direction ? move.value.target : wrap(index.value + offset)],
})))
let observer: IntersectionObserver | undefined
let animation: Animation | undefined

function wrap(position: number) {
  return (position + props.images.length) % props.images.length
}

function stopIntro() {
  observer?.disconnect()
  intro.value = false
}

onMounted(() => {
  if (!stage.value || !hasNeighbors.value || typeof IntersectionObserver === 'undefined') return
  observer = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) return
    observer?.disconnect()
    intro.value = true
  }, { threshold: 0.3 })
  observer.observe(stage.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  animation?.cancel()
})

async function slideTo(target: number, direction: 1 | -1) {
  if (move.value || target === index.value) return
  stopIntro()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    index.value = target
    return
  }

  move.value = { target, direction }
  await nextTick()
  const rail = track.value
  const outgoing = rail?.querySelector<HTMLElement>('[data-offset="0"]')
  const incoming = rail?.querySelector<HTMLElement>(`[data-offset="${direction}"]`)
  if (rail && outgoing && incoming) {
    await incoming.querySelector('img')?.decode().catch(() => undefined)
    if (!track.value) return
    const distance = outgoing.offsetLeft - incoming.offsetLeft
    animation = rail.animate(
      [{ transform: 'translateX(0)' }, { transform: `translateX(${distance}px)` }],
      { duration: 450, easing: 'cubic-bezier(.24,.74,.24,1)', fill: 'forwards' },
    )
    try {
      await animation.finished
    } catch {
      return
    }
  }

  index.value = target
  move.value = undefined
  await nextTick()
  animation?.cancel()
  animation = undefined
}

function step(direction: 1 | -1) {
  if (hasNeighbors.value) void slideTo(wrap(index.value + direction), direction)
}

function jump(target: number) {
  const distance = wrap(target - index.value)
  void slideTo(target, distance <= props.images.length / 2 ? 1 : -1)
}

function zoom(event: MouseEvent) {
  if (move.value) return
  stopIntro()
  emit('zoom', event)
}
</script>

<template>
  <div
    v-if="active"
    class="carousel"
    @keydown.left.prevent="step(-1)"
    @keydown.right.prevent="step(1)"
  >
    <div
      ref="stage"
      class="stage"
      :class="{ 'is-moving': move, 'is-single': !hasNeighbors }"
    >
      <div class="hint">
        <div ref="track" class="track" :class="{ 'is-intro': intro }" @animationend="intro = false">
          <div
            v-for="{ offset, image } in slides"
            :key="offset"
            class="slide"
            :class="{ 'is-current': offset === (move?.direction ?? 0) }"
            :data-offset="offset"
            :aria-hidden="offset !== 0 ? true : undefined"
          >
            <img
              v-if="image"
              :src="image.src"
              :alt="offset === 0 ? image.alt : ''"
              :width="image.width"
              :height="image.height"
              :loading="offset === move?.direction ? 'eager' : 'lazy'"
              decoding="async"
            />
          </div>
        </div>
      </div>
      <button
        v-if="hasNeighbors"
        class="zone zone-previous"
        type="button"
        aria-label="Previous image"
        @click="step(-1)"
      ></button>
      <button
        v-if="hasNeighbors"
        class="zone zone-next"
        type="button"
        aria-label="Next image"
        @click="step(1)"
      ></button>
      <button
        class="zone zone-zoom"
        type="button"
        :aria-label="'View full image: ' + (active.caption ?? active.alt)"
        aria-haspopup="dialog"
        @click="zoom"
      ></button>
    </div>
    <p class="caption" aria-live="polite">{{ active.caption ?? active.alt }}</p>
    <div v-if="hasNeighbors" class="dots" role="group" aria-label="Choose an image">
      <button
        v-for="(image, position) in images"
        :key="image.assetId + ':' + position"
        class="dot"
        type="button"
        :aria-label="image.caption ?? image.alt"
        :aria-current="position === index ? 'true' : undefined"
        @click="jump(position)"
      ></button>
    </div>
  </div>
</template>

<style scoped src="./ProjectGalleryCarousel.css"></style>

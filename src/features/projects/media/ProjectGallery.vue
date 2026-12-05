<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { ImageRef } from '@/domain/content/schema'
import ActionButton from '@/ui/ActionButton.vue'
import BaseDialog from '@/ui/BaseDialog.vue'
import MediaFigure from '@/ui/MediaFigure.vue'
import ProjectGalleryCarousel from './ProjectGalleryCarousel.vue'
import { projectImage } from './projectImage'

const props = withDefaults(
  defineProps<{ images: readonly ImageRef[]; title?: string; variant?: 'default' | 'editorial' | 'portrait' | 'carousel' }>(),
  { title: 'Gallery', variant: 'default' },
)

const galleryId = useId()
const items = computed(() => props.images.flatMap((image) => {
  const item = projectImage(image)
  return item ? [item] : []
}))
const open = ref(false)
const index = ref(0)
const active = computed(() => items.value[index.value])
const isCarousel = computed(() => props.variant === 'carousel')

watch(items, () => {
  index.value = 0
  open.value = false
})

function activate(nextIndex: number, event: MouseEvent) {
  if (event.currentTarget instanceof HTMLElement) {
    event.currentTarget.focus({ preventScroll: true })
  }
  index.value = nextIndex
  open.value = true
}

function step(change: number) {
  const count = items.value.length
  if (count < 2) return
  index.value = (index.value + change + count) % count
}
</script>

<template>
  <section
    v-if="items.length"
    :aria-labelledby="galleryId"
    class="gallery"
    :class="{
      'gallery-editorial': variant === 'editorial',
      'gallery-portrait': variant === 'portrait',
      'gallery-carousel': isCarousel,
    }"
    :aria-roledescription="isCarousel ? 'carousel' : undefined"
  >
    <h2 :id="galleryId" :class="{ 'visually-hidden': variant === 'portrait' }">{{ title }}</h2>
    <ProjectGalleryCarousel
      v-if="isCarousel"
      v-model:index="index"
      :images="items"
      @zoom="activate(index, $event)"
    />
    <ul v-else class="gallery-grid" role="list">
      <li v-for="(image, itemIndex) in items" :key="image.assetId + ':' + itemIndex" class="gallery-item">
        <button
          v-if="variant !== 'default'"
          class="gallery-cover"
          type="button"
          :aria-label="'View full image: ' + (image.caption ?? image.alt)"
          aria-haspopup="dialog"
          @click="activate(itemIndex, $event)"
        >
          <img
            :src="image.src"
            :alt="image.alt"
            :width="image.width"
            :height="image.height"
            :loading="variant === 'portrait' || itemIndex === 0 ? 'eager' : 'lazy'"
            decoding="async"
          />
          <span v-if="variant === 'editorial' && image.caption" class="gallery-caption">{{ image.caption }}</span>
          <span class="gallery-expand" aria-hidden="true">⤢</span>
        </button>
        <template v-else>
          <MediaFigure
            :src="image.src"
            :alt="image.alt"
            :caption="image.caption"
            :width="image.width"
            :height="image.height"
          />
          <ActionButton
            class="open-image"
            variant="secondary"
            :aria-label="image.alt ? 'Open image: ' + image.alt : 'Open image ' + (itemIndex + 1)"
            @click="activate(itemIndex, $event)"
          >Open image</ActionButton>
        </template>
        <p v-if="variant === 'portrait' && image.caption" class="portrait-caption">{{ image.caption }}</p>
      </li>
    </ul>

    <BaseDialog
      v-model:open="open"
      :title="variant !== 'default' ? active?.caption ?? title : title"
      class="gallery-dialog"
      :class="{ 'gallery-dialog-editorial': variant !== 'default' }"
      @keydown.left.prevent="step(-1)"
      @keydown.right.prevent="step(1)"
    >
      <div v-if="open && active" class="preview">
        <img
          v-if="variant !== 'default'"
          :src="active.src"
          :alt="active.alt"
          :width="active.width"
          :height="active.height"
        />
        <MediaFigure
          v-else
          :key="active.src"
          :src="active.src"
          :alt="active.alt"
          :caption="active.caption"
          :width="active.width"
          :height="active.height"
          loading="eager"
        />
        <p v-if="!isCarousel && items.length > 1" class="position" role="status">Image {{ index + 1 }} of {{ items.length }}</p>
      </div>
      <template v-if="!isCarousel && items.length > 1" #actions>
        <ActionButton @click="step(-1)">Previous image</ActionButton>
        <ActionButton @click="step(1)">Next image</ActionButton>
      </template>
    </BaseDialog>
  </section>
</template>

<style scoped src="./ProjectGallery.css"></style>

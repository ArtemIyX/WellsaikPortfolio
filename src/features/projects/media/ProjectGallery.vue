<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ImageRef } from '@/domain/content/schema'
import ActionButton from '@/ui/ActionButton.vue'
import BaseDialog from '@/ui/BaseDialog.vue'
import MediaFigure from '@/ui/MediaFigure.vue'
import { projectImage } from './projectImage'

const props = withDefaults(
  defineProps<{ images: readonly ImageRef[]; title?: string }>(),
  { title: 'Gallery' },
)

const items = computed(() => props.images.flatMap((image) => {
  const item = projectImage(image)
  return item ? [item] : []
}))
const open = ref(false)
const index = ref(0)
const active = computed(() => items.value[index.value])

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
  <section v-if="items.length" class="gallery">
    <h2>{{ title }}</h2>
    <ul class="gallery-grid">
      <li v-for="(image, itemIndex) in items" :key="image.assetId + ':' + itemIndex" class="gallery-item">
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
      </li>
    </ul>

    <BaseDialog
      v-model:open="open"
      :title="title"
      class="gallery-dialog"
      @keydown.left.prevent="step(-1)"
      @keydown.right.prevent="step(1)"
    >
      <div v-if="open && active" class="preview">
        <MediaFigure
          :key="active.src"
          :src="active.src"
          :alt="active.alt"
          :caption="active.caption"
          :width="active.width"
          :height="active.height"
          loading="eager"
        />
        <p v-if="items.length > 1" class="position" role="status">Image {{ index + 1 }} of {{ items.length }}</p>
      </div>
      <template v-if="items.length > 1" #actions>
        <ActionButton @click="step(-1)">Previous image</ActionButton>
        <ActionButton @click="step(1)">Next image</ActionButton>
      </template>
    </BaseDialog>
  </section>
</template>

<style scoped src="./ProjectGallery.css"></style>

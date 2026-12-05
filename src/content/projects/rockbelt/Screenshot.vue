<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import type { ImageRef } from '@/domain/content/schema'
import { projectImage } from '@/features/projects/media/projectImage'
import BaseDialog from '@/ui/BaseDialog.vue'

const props = defineProps<{
  image: ImageRef
  label: string
  priority?: boolean
}>()
const image = computed(() => projectImage(props.image))
const open = ref(false)
const trigger = useTemplateRef<HTMLButtonElement>('trigger')

function show() {
  trigger.value?.focus({ preventScroll: true })
  open.value = true
}
</script>

<template>
  <div v-if="image" class="shot">
    <button
      ref="trigger"
      type="button"
      :aria-label="'View full ' + label.toLowerCase() + ' screenshot'"
      aria-haspopup="dialog"
      @click="show"
    >
      <img
        :src="image.src"
        :alt="image.alt"
        :width="image.width"
        :height="image.height"
        :loading="priority ? 'eager' : 'lazy'"
        :fetchpriority="priority ? 'high' : undefined"
        decoding="async"
      />
    </button>
    <BaseDialog v-model:open="open" class="screenshot-dialog" :title="label">
      <img v-if="open" :src="image.src" :alt="image.alt" :width="image.width" :height="image.height" />
    </BaseDialog>
  </div>
</template>

<style scoped>
.shot button {
  display: block;
  inline-size: 100%;
  aspect-ratio: 16 / 9;
  overflow: clip;
  padding: 0;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--shot-radius, var(--radius-media));
  background: var(--color-elevated);
  cursor: zoom-in;
}

.shot button img {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  object-fit: cover;
}

.screenshot-dialog {
  inline-size: fit-content;
  max-inline-size: min(84rem, 100% - var(--space-6));
}

.screenshot-dialog img {
  display: block;
  inline-size: auto;
  block-size: auto;
  max-inline-size: 100%;
  max-block-size: 76dvh;
  margin-inline: auto;
}

@media (prefers-reduced-motion: no-preference) {
  .shot button img {
    transition: scale 420ms var(--easing-standard);
  }

  .shot button:is(:hover, :focus-visible) img {
    scale: 1.035;
  }
}
</style>

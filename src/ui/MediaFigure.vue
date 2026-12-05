<script setup lang="ts">
import { useTemplateRef } from 'vue'
import Skeleton from './Skeleton.vue'
import { useImageLoad } from './useImageLoad'

const props = withDefaults(
  defineProps<{
    src: string
    alt: string
    caption?: string
    width?: number
    height?: number
    loading?: 'lazy' | 'eager'
  }>(),
  { loading: 'lazy' },
)
const image = useTemplateRef<HTMLImageElement>('image')
const { state, settle } = useImageLoad(() => props.src, image)
</script>

<template>
  <figure class="media">
    <div class="media-surface" :data-state="state">
      <img
        v-if="state !== 'failed'"
        :key="src"
        ref="image"
        :src="src"
        :alt="alt"
        :width="width"
        :height="height"
        :loading="loading"
        decoding="async"
        @load="settle($event, 'loaded')"
        @error="settle($event, 'failed')"
      />
      <Skeleton v-if="state === 'pending'" class="media-skeleton" layout="media" label="Loading image" />
      <p v-else-if="state === 'failed'" class="media-error" role="status">Image could not load.</p>
    </div>
    <figcaption v-if="caption">{{ caption }}</figcaption>
  </figure>
</template>

<style scoped src="./MediaFigure.css"></style>

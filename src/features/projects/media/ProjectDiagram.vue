<script setup lang="ts">
import { computed } from 'vue'
import type { ImageRef } from '@/domain/content/schema'
import MediaFigure from '@/ui/MediaFigure.vue'
import { projectImage } from './projectImage'

const props = defineProps<{ image: ImageRef; title: string; description?: string }>()
const figure = computed(() => projectImage(props.image))
</script>

<template>
  <section v-if="figure" class="diagram">
    <h2>{{ title }}</h2>
    <p v-if="description" class="description">{{ description }}</p>
    <MediaFigure
      class="diagram-image"
      :src="figure.src"
      :alt="figure.alt"
      :caption="figure.caption"
      :width="figure.width"
      :height="figure.height"
    />
  </section>
</template>

<style scoped src="./ProjectDiagram.css"></style>

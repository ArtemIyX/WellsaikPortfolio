<script setup lang="ts">
import { computed } from 'vue'
import { assetRecord } from '@/domain/content/catalog'
import type { ImageRef } from '@/domain/content/schema'
import MediaFigure from '@/ui/MediaFigure.vue'

const props = defineProps<{
  image: ImageRef
  source: string
  loading?: 'lazy' | 'eager'
}>()
const dimensions = computed(() => {
  const asset = assetRecord(props.image.assetId)
  return asset?.kind === 'image' ? { width: asset.width, height: asset.height } : undefined
})
</script>

<template>
  <MediaFigure
    :src="source"
    :alt="image.alt"
    :caption="image.caption"
    :width="dimensions?.width"
    :height="dimensions?.height"
    :loading="loading"
  />
</template>

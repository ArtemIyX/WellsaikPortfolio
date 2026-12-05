<script setup lang="ts">
import { computed } from 'vue'
import { assetRecord, assetUrl } from '@/domain/content/catalog'
import type { ImageRef } from '@/domain/content/schema'
import MediaFigure from '@/ui/MediaFigure.vue'

const props = defineProps<{ image: ImageRef }>()
const logo = computed(() => {
  const asset = assetRecord(props.image.assetId)
  const src = assetUrl(props.image.assetId)
  return asset?.kind === 'image' && src ? { ...asset, src } : undefined
})
</script>

<template>
  <MediaFigure
    v-if="logo"
    class="studio-logo"
    :src="logo.src"
    :alt="image.alt"
    :caption="image.caption"
    :width="logo.width"
    :height="logo.height"
  />
</template>

<style scoped src="./StudioLogo.css"></style>

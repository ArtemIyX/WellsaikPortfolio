<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { assetUrl } from '@/domain/content/catalog'
import ProjectVideo from '@/features/projects/media/ProjectVideo.vue'
import ActionButton from '@/ui/ActionButton.vue'
import CatalogImage from './CatalogImage.vue'
import type { resolveProjectPreview } from './project-preview'

const props = defineProps<{
  preview: NonNullable<ReturnType<typeof resolveProjectPreview>>
  imageLoading?: 'lazy' | 'eager'
}>()
const poster = computed(() => {
  if (props.preview.kind !== 'video') return undefined
  const assetId = props.preview.video.poster
  const source = assetUrl(assetId)
  return assetId && source ? { image: { assetId, alt: '' }, source } : undefined
})

const videoOpen = ref(false)
const media = useTemplateRef<HTMLElement>('media')

async function openVideo() {
  videoOpen.value = true
  await nextTick()
  media.value?.querySelector('video')?.focus()
}
</script>

<template>
  <div ref="media" class="project-preview">
    <CatalogImage
      v-if="preview.kind === 'image'"
      :image="preview.image"
      :source="preview.source"
      :loading="imageLoading"
    />
    <ProjectVideo v-else-if="videoOpen" :video="preview.video" preview />
    <template v-else>
      <CatalogImage v-if="poster" :image="poster.image" :source="poster.source" :loading="imageLoading" />
      <ActionButton variant="secondary" @click="openVideo">Load {{ preview.video.title }}</ActionButton>
    </template>
  </div>
</template>

<style scoped src="./CatalogProjectPreview.css"></style>

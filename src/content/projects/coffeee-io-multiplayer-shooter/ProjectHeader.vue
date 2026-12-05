<script setup lang="ts">
import { computed, ref } from 'vue'
import { assetRecord, assetUrl } from '@/domain/content/catalog'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import type { EmploymentRole, Studio } from '@/domain/content/schema'
import { projectImage } from '@/features/projects/media/projectImage'
import BaseDialog from '@/ui/BaseDialog.vue'
import TextLink from '@/ui/TextLink.vue'

const props = defineProps<{
  project: Readonly<ProjectSummary>
  role?: Readonly<EmploymentRole>
  studio?: Pick<Studio, 'name'>
}>()

const byline = computed(() => [props.studio?.name, props.role?.title].filter(Boolean).join(' · '))
const media = 'projects/coffeee-io-multiplayer-shooter/'
const screenshots = [
  {
    assetId: media + 'wardefi_3.webp',
    alt: 'A warmly lit WarDefi map with brick walls, ramps, and overgrown planters.',
    caption: 'Arena',
  },
  {
    assetId: media + 'wardefi_1.webp',
    alt: 'In-game rifle view inside a tiled arena with a minimap and HUD.',
    caption: 'Gameplay',
  },
].flatMap((reference) => {
  const image = projectImage(reference)
  return image ? [{ ...image, caption: reference.caption }] : []
})
const whitepaperId = media + 'whitepaper.pdf'
const whitepaper = assetRecord(whitepaperId)?.kind === 'pdf' ? assetUrl(whitepaperId) : undefined

const open = ref(false)
const active = ref<(typeof screenshots)[number]>()
function showScreenshot(image: (typeof screenshots)[number], event: MouseEvent) {
  if (event.currentTarget instanceof HTMLElement) {
    event.currentTarget.focus({ preventScroll: true })
  }
  active.value = image
  open.value = true
}
</script>

<template>
  <header class="wardefi-hero">
    <div class="hero-copy">
      <h1 tabindex="-1">{{ project.title }}</h1>
      <p v-if="byline" class="byline">{{ byline }}</p>
      <p class="lead">{{ project.summary }}</p>
      <TextLink
        v-if="whitepaper"
        class="whitepaper"
        :href="whitepaper"
        target="_blank"
        variant="secondary"
      >Open whitepaper</TextLink>
    </div>

    <figure v-if="screenshots.length" class="visual" aria-label="WarDefi screenshots">
      <button
        v-for="image in screenshots"
        :key="image.assetId"
        class="screenshot"
        type="button"
        :aria-label="'View full ' + image.caption.toLowerCase() + ' screenshot'"
        aria-haspopup="dialog"
        @click="showScreenshot(image, $event)"
      >
        <img :src="image.src" :alt="image.alt" :width="image.width" :height="image.height" decoding="async" />
        <span>{{ image.caption }}</span>
      </button>
    </figure>

    <BaseDialog v-model:open="open" class="screenshot-dialog" :title="active?.caption ?? project.title">
      <img
        v-if="open && active"
        :src="active.src"
        :alt="active.alt"
        :width="active.width"
        :height="active.height"
      />
    </BaseDialog>
  </header>
</template>

<style scoped src="./project-header.css"></style>

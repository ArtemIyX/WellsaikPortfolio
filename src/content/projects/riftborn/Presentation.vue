<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import { projectImage } from '@/features/projects/media/projectImage'
import BaseDialog from '@/ui/BaseDialog.vue'

const props = defineProps<Pick<CustomPresentationProps, 'project'>>()
const featureCopy = [
  {
    title: 'A deep combat system',
    description: 'I built a first-person combat system that supports blades, bows, and magic, with distinct playstyles shaped by character abilities and weapon choice.',
    screenshot: 'Combat',
  },
  {
    title: 'Arenas with a 90s influence',
    description: 'The game brings a retro dark-fantasy look to multiplayer arena fights, with stone keeps and ruins setting the scene for its mix of melee and ranged combat.',
    screenshot: 'Arena',
  },
]

const features = computed(() => featureCopy.map((feature) => {
  const reference = props.project.gallery?.find(({ caption }) => caption === feature.screenshot)
  return { ...feature, image: reference && projectImage(reference) }
}))
const open = ref(false)
const active = ref<ReturnType<typeof projectImage>>()

function showScreenshot(image: NonNullable<ReturnType<typeof projectImage>>, event: MouseEvent) {
  if (event.currentTarget instanceof HTMLElement) {
    event.currentTarget.focus({ preventScroll: true })
  }
  active.value = image
  open.value = true
}
</script>

<template>
  <section class="work" aria-labelledby="riftborn-work">
    <div>
      <h2 id="riftborn-work">My work</h2>
      <p class="intro">I built Riftborn from scratch in C++ with Unreal Engine 5. I brought the project to Steam as an experiment to see whether a playable demo could generate interest in a retro-styled multiplayer slasher.</p>
    </div>
    <div class="features">
      <article v-for="feature in features" :key="feature.title" class="feature">
        <button
          v-if="feature.image"
          class="shot"
          type="button"
          :aria-label="'View full ' + feature.screenshot.toLowerCase() + ' screenshot'"
          aria-haspopup="dialog"
          @click="showScreenshot(feature.image, $event)"
        >
          <img
            :src="feature.image.src"
            :alt="feature.image.alt"
            :width="feature.image.width"
            :height="feature.image.height"
            loading="lazy"
            decoding="async"
          />
        </button>
        <div class="feature-copy">
          <h3>{{ feature.title }}</h3>
          <p>{{ feature.description }}</p>
        </div>
      </article>
    </div>
    <p class="stack">Unreal Engine 5 · C++ · Multiplayer · Steam</p>
  </section>

  <BaseDialog v-model:open="open" class="screenshot-dialog" :title="active?.caption ?? 'Riftborn'">
    <img v-if="open && active" :src="active.src" :alt="active.alt" :width="active.width" :height="active.height" />
  </BaseDialog>
</template>

<style scoped src="./presentation.css"></style>

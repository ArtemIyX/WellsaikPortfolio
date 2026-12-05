<script setup lang="ts">
import type { ProjectSummary } from '@/domain/content/catalog-types'
import { projectImage } from '@/features/projects/media/projectImage'

defineProps<{ project: Readonly<ProjectSummary> }>()

const hero = projectImage({
  assetId: 'projects/riftborn/riftborn_2.webp',
  alt: 'First-person view of a drawn bow in a misty stone keep.',
})
</script>

<template>
  <div class="riftborn-intro">
    <header class="hero">
      <img
        v-if="hero"
        class="hero-art"
        :src="hero.src"
        :alt="hero.alt"
        :width="hero.width"
        :height="hero.height"
        fetchpriority="high"
      />
      <div class="hero-copy">
        <h1 tabindex="-1">{{ project.title }}</h1>
        <p>A multiplayer first-person slasher set in dark-fantasy arenas, with a visual style inspired by 1990s games.</p>
      </div>
    </header>
    <dl class="results" aria-label="Riftborn project highlights">
      <div><dt>Developer</dt><dd>Solo</dd></div>
      <div><dt>To a Steam page and playable demo</dt><dd>&lt;1 month</dd></div>
      <div><dt>Steam wishlists</dt><dd>10,000</dd></div>
    </dl>
  </div>
</template>

<style scoped src="./project-header.css"></style>

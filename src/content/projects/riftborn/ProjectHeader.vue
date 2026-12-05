<script setup lang="ts">
import type { ProjectSummary } from '@/domain/content/catalog-types'

defineProps<{ project: Readonly<ProjectSummary> }>()
</script>

<template>
  <div class="riftborn-intro">
    <header class="hero">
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

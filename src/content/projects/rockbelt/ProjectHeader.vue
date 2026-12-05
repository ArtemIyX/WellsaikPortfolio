<script setup lang="ts">
import type { ProjectSummary } from '@/domain/content/catalog-types'
import TextLink from '@/ui/TextLink.vue'
import Screenshot from './Screenshot.vue'

defineProps<{ project: Readonly<ProjectSummary> }>()

const hero = {
  assetId: 'projects/rockbelt/rock_3.webp',
  alt: 'A RockBelt match with colored units on a square board and a blue sidebar.',
}
</script>

<template>
  <div class="rockbelt-intro">
    <header class="hero">
      <div class="hero-copy">
        <h1 tabindex="-1">{{ project.title }}</h1>
        <p class="role">Lead programmer · Unreal Engine 5</p>
        <p class="lead">A turn-based strategy game for two to eight players. Maneuver your units across the board and capture the opposing core.</p>
        <TextLink
          v-for="link in project.links"
          :key="link.url"
          class="play"
          :href="link.url"
          target="_blank"
          variant="primary"
        >{{ link.label }}</TextLink>
      </div>
      <Screenshot :image="hero" label="Match" priority />
    </header>
    <dl class="results" aria-label="RockBelt project highlights">
      <div><dt>From project start to itch.io</dt><dd>1 month</dd></div>
      <div><dt>Windows download</dt><dd>~40 MB</dd></div>
      <div><dt>On a laptop with no dedicated GPU in my test</dt><dd>240+ FPS</dd></div>
      <div><dt>Playable unit types</dt><dd>3</dd></div>
    </dl>
  </div>
</template>

<style scoped src="./project-header.css"></style>

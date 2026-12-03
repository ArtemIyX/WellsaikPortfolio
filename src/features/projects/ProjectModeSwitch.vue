<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import type { ProjectMode } from '@/router/project-query'

defineProps<{
  active: ProjectMode
  modeLocation: (mode: ProjectMode) => RouteLocationRaw
}>()

const modes = [
  { id: 'showcase', label: 'Showcase' },
  { id: 'explorer', label: 'Explorer' },
  { id: 'graph', label: 'Graph' },
] as const
</script>

<template>
  <nav class="mode-switch" aria-label="Project views">
    <RouterLink
      v-for="mode in modes"
      :key="mode.id"
      v-slot="{ href, navigate }"
      :to="modeLocation(mode.id)"
      custom
    >
      <a :href="href" :aria-current="active === mode.id ? 'page' : undefined" @click="navigate">
        {{ mode.label }}
      </a>
    </RouterLink>
  </nav>
</template>

<style scoped src="./ProjectModeSwitch.css"></style>

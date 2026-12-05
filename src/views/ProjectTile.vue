<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { assetUrl } from '@/domain/content/catalog'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import { focusProjectLink } from '@/features/projects/focusProjectLink'
import { projectKindLabels } from '@/features/projects/project-facts'
import { routeForProject } from '@/router/routes'
import { resolveProjectPreview } from './project-preview'

const props = defineProps<{ project: ProjectSummary }>()
const imageUrl = computed(() => {
  const preview = resolveProjectPreview(props.project)
  return preview?.kind === 'image' ? preview.source : assetUrl(preview?.video.poster)
})
</script>

<template>
  <article class="project-tile" :data-importance="project.gridImportance ?? 1">
    <img v-if="imageUrl" class="tile-art" :src="imageUrl" alt="" loading="lazy" decoding="async">
    <div class="tile-content">
      <p>{{ projectKindLabels[project.kind] }}</p>
      <h3>
        <RouterLink
          class="tile-link"
          :to="routeForProject(project.id)"
          :data-focus-key="'project:' + project.id"
          @click.capture="focusProjectLink"
        >{{ project.title }}</RouterLink>
      </h3>
    </div>
  </article>
</template>

<style scoped src="./ProjectTile.css"></style>

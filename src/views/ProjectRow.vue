<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { assetUrl } from '@/domain/content/catalog'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import { getProjectContext } from '@/domain/content/selectors'
import { focusProjectLink } from '@/features/projects/focusProjectLink'
import { projectKindLabels } from '@/features/projects/project-facts'
import { projectTileKind } from '@/features/projects/projectTileKind'
import { routeForProject } from '@/router/routes'

const props = defineProps<{ project: ProjectSummary }>()
const technologies = computed(() => getProjectContext(props.project).technologies)
const coverUrl = computed(() => assetUrl(props.project.catalogCovers?.list))
</script>

<template>
  <article class="row" :data-project-kind="projectTileKind[project.kind]">
    <div class="details">
      <h3>
        <RouterLink
          :to="routeForProject(project.id)"
          :data-focus-key="'project:' + project.id"
          @click.capture="focusProjectLink"
        >{{ project.title }}</RouterLink>
      </h3>
      <p>{{ project.summary }}</p>
      <div class="row-meta">
        <span class="project-kind">{{ projectKindLabels[project.kind] }}</span>
        <ul v-if="technologies.length" class="technologies" role="list" aria-label="Technologies">
          <li v-for="technology in technologies" :key="technology.id">{{ technology.label }}</li>
        </ul>
      </div>
    </div>

    <img
      v-if="coverUrl"
      class="row-cover"
      :src="coverUrl"
      alt=""
      width="256"
      height="128"
      loading="lazy"
      decoding="async"
      fetchpriority="low"
    >
  </article>
</template>

<style scoped src="./ProjectRow.css"></style>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import { routeForProject } from '@/router/routes'
import TextLink from '@/ui/TextLink.vue'
import ProjectGraphLoader from './ProjectGraphLoader.vue'

const props = defineProps<{
  projects: readonly ProjectSummary[]
  explorerLocation: RouteLocationRaw
}>()
const headingId = useId()
const matchingProjectIds = computed(() => new Set(props.projects.map(({ id }) => id)))

function focusProjectLink(event: MouseEvent) {
  if (
    !event.defaultPrevented && event.button === 0 &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
    event.currentTarget instanceof HTMLAnchorElement
  ) event.currentTarget.focus({ preventScroll: true })
}
</script>

<template>
  <div class="graph-workspace">
    <ProjectGraphLoader :matching-project-ids="matchingProjectIds" />

    <section class="graph-alternative" :aria-labelledby="headingId">
      <header class="alternative-header">
        <h2 :id="headingId">Matching projects</h2>
        <TextLink :to="explorerLocation">Open in Explorer</TextLink>
      </header>
      <ul class="alternative-links">
        <li v-for="project in projects" :key="project.id">
          <RouterLink
            :to="routeForProject(project.id)"
            :data-focus-key="'graph-list-project:' + project.id"
            @click.capture="focusProjectLink"
          >
            {{ project.title }}
          </RouterLink>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped src="./ProjectGraphWorkspace.css"></style>

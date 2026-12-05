<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { catalog } from '@/domain/content/catalog'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import { routeForProject } from '@/router/routes'
import TextLink from '@/ui/TextLink.vue'
import CatalogProjectPreview from './CatalogProjectPreview.vue'
import { resolveProjectPreview } from './project-preview'

const props = defineProps<{ project: ProjectSummary }>()
const categories = computed(() => catalog.categories
  .filter(({ id }) => props.project.categoryIds.includes(id))
  .map(({ label }) => label)
  .join(' · '))
const technologies = computed(() => catalog.technologies
  .filter(({ id }) => props.project.technologyIds.includes(id)))
const preview = computed(() => resolveProjectPreview(props.project))

function focusProjectLink(event: MouseEvent) {
  if (
    !event.defaultPrevented && event.button === 0 &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
    event.currentTarget instanceof HTMLAnchorElement
  ) event.currentTarget.focus({ preventScroll: true })
}
</script>

<template>
  <article class="feature" :class="{ 'feature-with-media': preview }">
    <div class="feature-copy">
      <p v-if="categories" class="feature-category">{{ categories }}</p>
      <h3>
        <RouterLink
          :to="routeForProject(project.id)"
          :data-focus-key="'project:' + project.id"
          @click.capture="focusProjectLink"
        >
          {{ project.title }}
        </RouterLink>
      </h3>
      <p class="feature-summary">{{ project.summary }}</p>
      <ul v-if="technologies.length" class="feature-technologies" aria-label="Technologies">
        <li v-for="technology in technologies" :key="technology.id">{{ technology.label }}</li>
      </ul>
      <TextLink
        class="feature-link"
        :to="routeForProject(project.id)"
        :aria-label="'View project: ' + project.title"
        :data-focus-key="'overview-action:' + project.id"
        variant="secondary"
        @click.capture="focusProjectLink"
      >
        View project
      </TextLink>
    </div>

    <CatalogProjectPreview v-if="preview" class="feature-image" :preview="preview" />
  </article>
</template>

<style scoped src="./OverviewFeature.css"></style>

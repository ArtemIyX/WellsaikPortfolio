<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { assetUrl, catalog } from '@/domain/content/catalog'
import { formatProjectPeriod, projectStatusLabels } from '@/features/projects/project-facts'
import { projectKindLabels } from '@/features/projects/projectFilters'
import { routeForProject } from '@/router/routes'
import Tag from '@/ui/Tag.vue'
import CatalogImage from './CatalogImage.vue'

type CatalogProject = (typeof catalog.projects)[number]
const props = withDefaults(
  defineProps<{ project: CatalogProject; display?: 'overview' | 'showcase' | 'explorer' }>(),
  { display: 'overview' },
)

const categories = computed(() => catalog.categories
  .filter(({ id }) => props.project.categoryIds.includes(id))
  .map(({ label }) => label))
const technologies = computed(() => catalog.technologies
  .filter(({ id }) => props.project.technologyIds.includes(id)))
const coverUrl = computed(() => props.project.cover && assetUrl(props.project.cover.assetId))
const classification = computed(() => (
  props.display === 'overview'
    ? categories.value
    : [...categories.value, projectKindLabels[props.project.kind]]
).join(' · '))
const period = computed(() => formatProjectPeriod(props.project.period))
const roles = computed(() =>
  props.project.roleIds.flatMap((id) => {
    const role = catalog.roles.find((entry) => entry.id === id)
    return role ? [role.title] : []
  }),
)

function focusProjectLink(event: MouseEvent) {
  if (
    !event.defaultPrevented && event.button === 0 &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
    event.currentTarget instanceof HTMLAnchorElement
  ) event.currentTarget.focus({ preventScroll: true })
}
</script>

<template>
  <article class="row" :data-display="display" :class="{ 'row-with-media': coverUrl }">
    <div class="details">
      <p v-if="classification" class="eyebrow">{{ classification }}</p>
      <h3>
        <RouterLink
          :to="routeForProject(project.id)"
          :data-focus-key="'project:' + project.id"
          @click.capture="focusProjectLink"
        >
          {{ project.title }}
        </RouterLink>
      </h3>
      <p>{{ project.summary }}</p>
      <dl v-if="display !== 'overview' && (roles.length || project.status || period)" class="row-facts">
        <div v-if="roles.length">
          <dt>{{ roles.length === 1 ? 'Role' : 'Roles' }}</dt>
          <dd>{{ roles.join(' · ') }}</dd>
        </div>
        <div v-if="project.status">
          <dt>Status</dt>
          <dd>{{ projectStatusLabels[project.status] }}</dd>
        </div>
        <div v-if="period">
          <dt>Period</dt>
          <dd>{{ period }}</dd>
        </div>
      </dl>
      <ul v-if="technologies.length" class="tags" aria-label="Technologies">
        <li v-for="technology in technologies" :key="technology.id"><Tag>{{ technology.label }}</Tag></li>
      </ul>
    </div>

    <CatalogImage v-if="project.cover && coverUrl" :image="project.cover" :source="coverUrl" />
  </article>
</template>

<style scoped src="./ProjectRow.css"></style>

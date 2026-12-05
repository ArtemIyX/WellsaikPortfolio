<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { assetUrl, catalog } from '@/domain/content/catalog'
import { focusProjectLink } from '@/features/projects/focusProjectLink'
import {
  formatProjectPeriod,
  projectKindLabels,
  projectStatusLabels,
} from '@/features/projects/project-facts'
import { routeForProject } from '@/router/routes'
import Tag from '@/ui/Tag.vue'
import CatalogImage from './CatalogImage.vue'
import CatalogProjectPreview from './CatalogProjectPreview.vue'
import { resolveProjectPreview } from './project-preview'

type CatalogProject = (typeof catalog.projects)[number]
const props = defineProps<{ project: CatalogProject; display: 'showcase' | 'explorer' }>()

const categories = computed(() => catalog.categories
  .filter(({ id }) => props.project.categoryIds.includes(id))
  .map(({ label }) => label))
const technologies = computed(() => catalog.technologies
  .filter(({ id }) => props.project.technologyIds.includes(id)))
const coverUrl = computed(() =>
  props.display === 'explorer' ? assetUrl(props.project.cover?.assetId) : undefined,
)
const preview = computed(() => props.display === 'showcase' ? resolveProjectPreview(props.project) : undefined)
const classification = computed(() =>
  [...categories.value, projectKindLabels[props.project.kind]].join(' · '),
)
const period = computed(() => formatProjectPeriod(props.project.period))
const roles = computed(() =>
  props.project.roleIds.flatMap((id) => {
    const role = catalog.roles.find((entry) => entry.id === id)
    return role ? [role.title] : []
  }),
)
</script>

<template>
  <article class="row" :data-display="display" :class="{ 'row-with-media': preview || coverUrl }">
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
      <dl v-if="roles.length || project.status || period" class="row-facts">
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

    <CatalogProjectPreview
      v-if="preview"
      class="showcase-preview"
      :data-preview-kind="preview.kind"
      :preview="preview"
    />
    <CatalogImage v-else-if="project.cover && coverUrl" class="row-cover" :image="project.cover" :source="coverUrl" />
  </article>
</template>

<style scoped src="./ProjectRow.css"></style>

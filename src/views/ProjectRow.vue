<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { assetUrl, catalog } from '@/domain/content/catalog'
import { routeForProject } from '@/router/routes'
import Tag from '@/ui/Tag.vue'
import CatalogImage from './CatalogImage.vue'

type CatalogProject = (typeof catalog.projects)[number]
const props = defineProps<{ project: CatalogProject }>()

const categories = computed(() => catalog.categories
  .filter(({ id }) => props.project.categoryIds.includes(id))
  .map(({ label }) => label))
const technologies = computed(() => catalog.technologies
  .filter(({ id }) => props.project.technologyIds.includes(id)))
const coverUrl = computed(() => props.project.cover && assetUrl(props.project.cover.assetId))
</script>

<template>
  <article class="row" :class="{ 'row-with-media': coverUrl }">
    <div class="details">
      <p v-if="categories.length" class="eyebrow">{{ categories.join(' · ') }}</p>
      <h3>
        <RouterLink :to="routeForProject(project.id)" :data-focus-key="'project:' + project.id">
          {{ project.title }}
        </RouterLink>
      </h3>
      <p>{{ project.summary }}</p>
      <ul v-if="technologies.length" class="tags" aria-label="Technologies">
        <li v-for="technology in technologies" :key="technology.id"><Tag>{{ technology.label }}</Tag></li>
      </ul>
    </div>

    <CatalogImage v-if="project.cover && coverUrl" :image="project.cover" :source="coverUrl" />
  </article>
</template>

<style scoped src="./ProjectRow.css"></style>

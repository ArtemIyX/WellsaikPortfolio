<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useNavigation } from '@/app/navigation'
import { assetUrl, catalog } from '@/domain/content/catalog'
import Tag from '@/ui/Tag.vue'
import CatalogImage from './CatalogImage.vue'
import WorkspacePage from './WorkspacePage.vue'

const route = useRoute()
const navigation = useNavigation()
const project = computed(() => catalog.projects.find(({ id }) => id === route.params.projectId))
const returnLink = computed(() => navigation.returnLink({ kind: 'project', id: project.value?.id ?? '' }))
const coverUrl = computed(() => project.value?.cover && assetUrl(project.value.cover.assetId))
const technologies = computed(() =>
  catalog.technologies.filter(({ id }) => project.value?.technologyIds.includes(id)),
)
</script>

<template>
  <WorkspacePage v-if="project" :title="project.title" :description="project.summary" document>
    <template #before-title>
      <RouterLink :to="returnLink.to" custom v-slot="{ href }">
        <a class="return-link" :href="href" @click="returnLink.onClick">Back to projects</a>
      </RouterLink>
    </template>
    <div class="workspace-content">
      <ul v-if="technologies.length" class="detail-tags" aria-label="Technologies">
        <li v-for="technology in technologies" :key="technology.id"><Tag>{{ technology.label }}</Tag></li>
      </ul>
      <CatalogImage v-if="project.cover && coverUrl" :image="project.cover" :source="coverUrl" />
    </div>
  </WorkspacePage>
</template>

<style scoped src="./ProjectDetailPage.css"></style>

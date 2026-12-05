<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useNavigation } from '@/app/navigation'
import { catalog } from '@/domain/content/catalog'
import { routeForProject } from '@/router/routes'
import { formatPeriod } from './formatPeriod'
import WorkspacePage from './WorkspacePage.vue'

const route = useRoute()
const navigation = useNavigation()
const studio = computed(() => catalog.studios.find(({ id }) => id === route.params.studioId))
const roles = computed(() => catalog.roles.filter(({ studioId }) => studioId === studio.value?.id))
const returnLink = computed(() => navigation.returnLink({ kind: 'studio', id: studio.value?.id ?? '' }))

function roleProjects(id: string) {
  return catalog.projects.filter(({ roleIds }) => roleIds.includes(id))
}
</script>

<template>
  <WorkspacePage v-if="studio" :title="studio.name" :description="studio.description" document>
    <template #before-title>
      <RouterLink :to="returnLink.to" custom v-slot="{ href }">
        <a class="return-link" :href="href" @click="returnLink.onClick">Back to career</a>
      </RouterLink>
    </template>
    <div class="workspace-content">
      <article v-for="role in roles" :key="role.id" class="directory-row">
        <h2>{{ role.title }}</h2>
        <p v-if="formatPeriod(role.period)" class="period">{{ formatPeriod(role.period) }}</p>
        <p v-if="role.summary">{{ role.summary }}</p>
        <ul v-if="roleProjects(role.id).length" class="roles" aria-label="Projects">
          <li v-for="project in roleProjects(role.id)" :key="project.id">
            <RouterLink :to="routeForProject(project.id)" :data-focus-key="'project:' + project.id">{{ project.title }}</RouterLink>
          </li>
        </ul>
      </article>
      <a v-if="studio.website" :href="studio.website">Studio website</a>
    </div>
  </WorkspacePage>
</template>

<style scoped src="./DirectoryPage.css"></style>

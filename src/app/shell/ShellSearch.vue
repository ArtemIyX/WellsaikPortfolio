<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseDialog from '@/ui/BaseDialog.vue'
import TextLink from '@/ui/TextLink.vue'
import { catalog } from '@/domain/content/catalog'
import { routeForProject, routeForWorkspace } from '@/router/routes'
import { findCatalogProjects } from './searchCatalog'

const open = defineModel<boolean>('open', { required: true })
const search = ref('')
const results = computed(() => findCatalogProjects(search.value))
const projects = computed(() => results.value.slice(0, 8))
const countText = computed(() =>
  results.value.length === 1 ? '1 project found' : `${results.value.length} projects found`,
)

watch(open, (active) => {
  if (!active) search.value = ''
})
</script>

<template>
  <BaseDialog v-model:open="open" title="Search projects">
    <label class="field">
      <span>Project title, topic or technology</span>
      <input
        v-model="search"
        type="search"
        data-dialog-initial-focus
        autocomplete="off"
        @keydown.esc.stop.prevent="open = false"
      >
    </label>

    <p v-if="search.trim()" class="result-count" role="status">{{ countText }}</p>
    <ul v-if="projects.length" class="results">
      <li v-for="project in projects" :key="project.id">
        <TextLink :to="routeForProject(project.id)" @click="open = false">{{ project.title }}</TextLink>
      </li>
    </ul>
    <p v-else class="result-count">Try a different search.</p>
    <TextLink v-if="catalog.projects.length > 8" :to="routeForWorkspace('projects')" @click="open = false">
      Browse all projects
    </TextLink>
  </BaseDialog>
</template>

<style scoped src="./ShellSearch.css"></style>

<script setup lang="ts">
import { catalog } from '@/domain/content/catalog'
import WorkspacePage from './WorkspacePage.vue'
import ProjectRow from './ProjectRow.vue'
</script>

<template>
  <WorkspacePage title="Projects">
    <section v-if="catalog.projects.length" class="workspace-content" aria-labelledby="project-list">
      <h2 id="project-list">Project list</h2>
      <ProjectRow v-for="project in catalog.projects" :key="project.id" :project="project" />
    </section>
  </WorkspacePage>
</template>

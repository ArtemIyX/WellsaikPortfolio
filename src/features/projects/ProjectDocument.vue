<script setup lang="ts">
import { computed, type Component } from 'vue'
import type { ProjectDocuments } from '@/domain/content/document-types'
import type { AssetRecord, EmploymentRole, Project, Technology } from '@/domain/content/schema'
import ProjectBlockView from './presentation/ProjectBlockView.vue'
import { projectSections } from './presentation/sections'

const props = withDefaults(
  defineProps<{
    project: Readonly<Project>
    documents: ProjectDocuments
    technologies: readonly Technology[]
    roles?: readonly EmploymentRole[]
    getAsset: (id: string) => AssetRecord | undefined
    resolveAsset: (id: string) => string | undefined
    openProject: (id: string) => Promise<void>
    loadPresentation: (key: string) => Promise<Component>
  }>(),
  { roles: () => [] },
)

const sections = computed(() => projectSections(props.project, props.roles))
</script>

<template>
  <div v-if="sections.length" class="project-document">
    <ProjectBlockView
      v-for="(section, index) in sections"
      :key="project.id + ':' + section.type + ':' + index"
      :section="section"
      :project="project"
      :documents="documents"
      :technologies="technologies"
      :roles="roles"
      :get-asset="getAsset"
      :resolve-asset="resolveAsset"
      :open-project="openProject"
      :load-presentation="loadPresentation"
    />
  </div>
</template>

<style scoped src="./ProjectDocument.css"></style>

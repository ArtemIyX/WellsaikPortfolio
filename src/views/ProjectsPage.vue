<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { catalog } from '@/domain/content/catalog'
import { orderProjectList, orderProjects } from '@/features/projects/projectSort'
import { parseProjectLayout, serializeProjectLayout, type ProjectLayout } from '@/router/project-query'
import { routeForWorkspace } from '@/router/routes'
import EmptyState from '@/ui/EmptyState.vue'
import { useEntryReveal } from '@/ui/useEntryReveal'
import ProjectGrid from './ProjectGrid.vue'
import ProjectRow from './ProjectRow.vue'
import WorkTitle from './WorkTitle.vue'

defineProps<{ previousTitle?: string }>()

const layouts = [
  { id: 'grid', label: 'Grid' },
  { id: 'list', label: 'List' },
] as const

const route = useRoute()
const projects = orderProjects(catalog.projects)
const listProjects = orderProjectList(projects)
const layout = computed(() => parseProjectLayout(route.query))
const page = useTemplateRef<HTMLElement>('page')
const { revealFocusedEntry, finishReveal } = useEntryReveal(page)
const countLabel = `${projects.length} ${projects.length === 1 ? 'project' : 'projects'}`

watch(layout, finishReveal)

function deactivateOutgoingView(view: Element) {
  view.setAttribute('inert', '')
  view.setAttribute('aria-hidden', 'true')
  // Only the incoming copy should match history's focus key lookup.
  view.querySelectorAll('[data-focus-key]').forEach((link) => link.removeAttribute('data-focus-key'))
}

function layoutLocation(nextLayout: ProjectLayout) {
  return { ...routeForWorkspace('projects', serializeProjectLayout(nextLayout)), hash: route.hash }
}
</script>

<template>
  <div ref="page" class="projects-page" @focusin="revealFocusedEntry">
    <header class="projects-header">
      <div>
        <WorkTitle title="Projects" :previous-title="previousTitle" />
        <p v-if="projects.length" class="project-count" data-entry-reveal>{{ countLabel }}</p>
      </div>
      <nav v-if="projects.length" class="layout-switch" aria-label="Project layout">
        <RouterLink
          v-for="option in layouts"
          :key="option.id"
          v-slot="{ href, navigate }"
          :to="layoutLocation(option.id)"
          custom
        >
          <a
            :href="href"
            :aria-current="layout === option.id ? 'page' : undefined"
            @click="navigate"
          >{{ option.label }}</a>
        </RouterLink>
      </nav>
    </header>

    <EmptyState v-if="!projects.length" title="No projects published" data-entry-reveal />
    <div v-else class="project-view-stack">
      <Transition name="project-view" @before-leave="deactivateOutgoingView">
        <section :key="layout" class="project-view" :class="{ 'project-view-list': layout === 'list' }" :aria-labelledby="'project-view-' + layout">
          <h2 :id="'project-view-' + layout" class="visually-hidden">All projects</h2>
          <ProjectGrid v-if="layout === 'grid'" :projects="projects" data-entry-reveal />
          <template v-else>
            <ProjectRow v-for="project in listProjects" :key="project.id" :project="project" data-entry-reveal />
          </template>
        </section>
      </Transition>
    </div>
  </div>
</template>

<style scoped src="./ProjectsPage.css"></style>
<style scoped src="../ui/entry-reveal.css"></style>

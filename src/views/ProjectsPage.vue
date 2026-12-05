<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { catalog } from '@/domain/content/catalog'
import ProjectModeSwitch from '@/features/projects/ProjectModeSwitch.vue'
import { orderProjects } from '@/features/projects/projectSort'
import {
  parseExplorerLayout,
  parseProjectMode,
  serializeProjectMode,
  type ExplorerLayout,
  type ProjectMode,
} from '@/router/project-query'
import { routeForWorkspace } from '@/router/routes'
import EmptyState from '@/ui/EmptyState.vue'
import TextLink from '@/ui/TextLink.vue'
import { useEntryReveal } from '@/ui/useEntryReveal'
import ProjectRow from './ProjectRow.vue'
import ProjectTile from './ProjectTile.vue'
import WorkTitle from './WorkTitle.vue'

defineProps<{ previousTitle?: string }>()

const explorerLayouts = [
  { id: 'list', label: 'List' },
  { id: 'grid', label: 'Grid' },
] as const

const route = useRoute()
const projects = orderProjects(catalog.projects)
const featuredProjects = projects.filter(({ featuredOrder }) => featuredOrder !== undefined)
const displayMode = computed(() => parseProjectMode(route.query))
const explorerLayout = computed(() => parseExplorerLayout(route.query))
const page = useTemplateRef<HTMLElement>('page')
const { revealFocusedEntry, finishReveal } = useEntryReveal(page)

const countLabel = computed(() => {
  const showcase = displayMode.value === 'showcase'
  const count = showcase ? featuredProjects.length : projects.length
  return `${count}${showcase ? ' featured' : ''} ${count === 1 ? 'project' : 'projects'}`
})

watch([displayMode, explorerLayout], finishReveal)

function deactivateOutgoingView(view: Element) {
  view.setAttribute('inert', '')
  view.setAttribute('aria-hidden', 'true')
  // Only the incoming copy should match history's focus key lookup.
  view.querySelectorAll('[data-focus-key]').forEach((link) => link.removeAttribute('data-focus-key'))
}

function modeLocation(mode: ProjectMode, layout = explorerLayout.value) {
  return { ...routeForWorkspace('projects', serializeProjectMode(mode, layout)), hash: route.hash }
}

function layoutLocation(layout: ExplorerLayout) {
  return modeLocation('explorer', layout)
}
</script>

<template>
  <div ref="page" class="projects-page" @focusin="revealFocusedEntry">
    <header class="projects-header">
      <WorkTitle title="Projects" :previous-title="previousTitle" />
    </header>

    <EmptyState v-if="!projects.length" title="No projects published" data-entry-reveal />
    <template v-else>
      <ProjectModeSwitch :active="displayMode" :mode-location="modeLocation" />
      <div class="project-results">
        <p class="project-count" role="status" data-entry-reveal>{{ countLabel }}</p>
        <div class="project-view-stack">
          <Transition name="project-view" @before-leave="deactivateOutgoingView">
            <div :key="displayMode" class="project-view">
              <template v-if="displayMode === 'showcase'">
                <section
                  v-if="featuredProjects.length"
                  class="result-section showcase-section"
                  aria-labelledby="featured-projects"
                >
                  <h2 id="featured-projects" data-entry-reveal>Featured projects</h2>
                  <div class="showcase-entries">
                    <ProjectRow
                      v-for="project in featuredProjects"
                      :key="project.id"
                      :project="project"
                      display="showcase"
                      data-entry-reveal
                    />
                  </div>
                </section>
                <EmptyState v-else title="No featured projects" data-entry-reveal>
                  <TextLink :to="modeLocation('explorer')" variant="secondary">Browse Explorer</TextLink>
                </EmptyState>
              </template>

              <section v-else class="result-section" aria-labelledby="explorer-projects">
                <div class="explorer-header">
                  <h2 id="explorer-projects" data-entry-reveal>All projects</h2>
                  <nav class="layout-switch" aria-label="Explorer layout">
                    <RouterLink
                      v-for="layout in explorerLayouts"
                      :key="layout.id"
                      v-slot="{ href, navigate }"
                      :to="layoutLocation(layout.id)"
                      custom
                    >
                      <a
                        :href="href"
                        :aria-current="explorerLayout === layout.id ? 'page' : undefined"
                        @click="navigate"
                      >{{ layout.label }}</a>
                    </RouterLink>
                  </nav>
                </div>
                <div class="project-view-stack explorer-layout-stack">
                  <Transition name="project-view" @before-leave="deactivateOutgoingView">
                    <div :key="explorerLayout" class="project-view">
                      <div v-if="explorerLayout === 'grid'" class="project-grid">
                        <ProjectTile v-for="project in projects" :key="project.id" :project="project" data-entry-reveal />
                      </div>
                      <template v-else>
                        <ProjectRow
                          v-for="project in projects"
                          :key="project.id"
                          :project="project"
                          display="explorer"
                          data-entry-reveal
                        />
                      </template>
                    </div>
                  </Transition>
                </div>
              </section>
            </div>
          </Transition>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped src="./ProjectsPage.css"></style>
<style scoped src="../ui/entry-reveal.css"></style>

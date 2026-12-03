<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useNavigation } from '@/app/navigation'
import { catalog } from '@/domain/content/catalog'
import ProjectFilters from '@/features/projects/ProjectFilters.vue'
import ProjectModeSwitch from '@/features/projects/ProjectModeSwitch.vue'
import ProjectGraphWorkspace from '@/features/projects/graph/ProjectGraphWorkspace.vue'
import { useProjectQuery } from '@/features/projects/useProjectQuery'
import ActionButton from '@/ui/ActionButton.vue'
import EmptyState from '@/ui/EmptyState.vue'
import TextLink from '@/ui/TextLink.vue'
import ProjectRow from './ProjectRow.vue'

const {
  filters, draftQuery, results, options, modeLocation, changeFilter, setText, setSort, clear,
} = useProjectQuery()
const controls = useTemplateRef<InstanceType<typeof ProjectFilters>>('controls')
const navigation = useNavigation()
const filtersOpen = computed(() => navigation.viewState.projectFiltersOpen ?? false)

const displayMode = computed(() => filters.value.view)
const countLabel = computed(() => {
  const featuredOnly = displayMode.value === 'showcase' && !results.value.hasActiveFilters
  const count = featuredOnly ? results.value.featured.length : results.value.count
  const qualifier = featuredOnly ? 'featured' : 'matching'
  return `${count} ${qualifier} ${count === 1 ? 'project' : 'projects'}`
})

function clearFilters() {
  controls.value?.focusSearch()
  clear()
}

function updateFiltersDisclosure(open: boolean) {
  if (open !== filtersOpen.value) {
    navigation.setViewState({ ...navigation.viewState, projectFiltersOpen: open })
  }
}
</script>

<template>
  <div class="projects-page">
    <header class="projects-header">
      <h1 tabindex="-1">Projects</h1>
      <p>Selected work, project details, and the technologies behind them.</p>
    </header>

    <EmptyState v-if="!catalog.projects.length" title="No projects published" />
    <template v-else>
      <ProjectModeSwitch :active="displayMode" :mode-location="modeLocation" />
      <ProjectFilters
        ref="controls"
        :filters="filters"
        :draft-query="draftQuery"
        :options="options"
        :open="filtersOpen"
        :show-clear="results.hasActiveFilters && results.count > 0"
        @change-text="setText"
        @change-sort="setSort"
        @toggle-filter="changeFilter"
        @disclosure-change="updateFiltersDisclosure"
        @clear="clearFilters"
      />

      <div class="project-results">
        <p class="project-count" role="status">{{ countLabel }}</p>

        <EmptyState
          v-if="results.hasActiveFilters && !results.count"
          title="No matching projects"
          description="Adjust the search or clear the current filters."
        >
          <ActionButton variant="secondary" @click="clearFilters">Clear filters</ActionButton>
          <TextLink v-if="displayMode === 'graph'" :to="modeLocation('explorer')">Open in Explorer</TextLink>
        </EmptyState>

        <template v-else-if="displayMode === 'showcase'">
          <section
            v-if="results.featured.length"
            class="result-section"
            aria-labelledby="featured-projects"
          >
            <h2 id="featured-projects">Featured projects</h2>
            <ProjectRow
              v-for="project in results.featured"
              :key="project.id"
              :project="project"
              display="showcase"
            />
          </section>
          <EmptyState v-else-if="!results.hasFeatured" title="No featured projects">
            <TextLink :to="modeLocation('explorer')" variant="secondary">Browse Explorer</TextLink>
          </EmptyState>

          <section
            v-if="results.hasActiveFilters && results.other.length"
            class="result-section"
            aria-labelledby="more-matching-projects"
          >
            <h2 id="more-matching-projects">More matching projects</h2>
            <ProjectRow
              v-for="project in results.other"
              :key="project.id"
              :project="project"
              display="explorer"
            />
          </section>
        </template>

        <ProjectGraphWorkspace
          v-else-if="displayMode === 'graph'"
          :projects="results.matching"
          :explorer-location="modeLocation('explorer')"
        />

        <section v-else class="result-section" aria-labelledby="explorer-projects">
          <h2 id="explorer-projects">{{ results.hasActiveFilters ? 'Matching projects' : 'All projects' }}</h2>
          <ProjectRow
            v-for="project in results.matching"
            :key="project.id"
            :project="project"
            display="explorer"
          />
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped src="./ProjectsPage.css"></style>

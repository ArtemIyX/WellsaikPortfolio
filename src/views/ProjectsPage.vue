<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useNavigation } from '@/app/navigation'
import { catalog } from '@/domain/content/catalog'
import ProjectFilters from '@/features/projects/ProjectFilters.vue'
import ProjectModeSwitch from '@/features/projects/ProjectModeSwitch.vue'
import ProjectGraphWorkspace from '@/features/projects/graph/ProjectGraphWorkspace.vue'
import { useProjectQuery } from '@/features/projects/useProjectQuery'
import { projectSearch, type SearchResponse } from '@/features/search/searchService'
import ActionButton from '@/ui/ActionButton.vue'
import EmptyState from '@/ui/EmptyState.vue'
import ErrorState from '@/ui/ErrorState.vue'
import Skeleton from '@/ui/Skeleton.vue'
import TextLink from '@/ui/TextLink.vue'
import ProjectRow from './ProjectRow.vue'

type SearchState =
  | { kind: 'ready'; ranking?: SearchResponse }
  | { kind: 'pending' }
  | { kind: 'error'; allowReload: boolean }

const searchState = shallowRef<SearchState>({ kind: 'ready' })
const searchRetry = ref(0)
const {
  filters, draftQuery, results, options, modeLocation, changeFilter, setText, setSort, clear,
} = useProjectQuery({
  ranking: () => searchState.value.kind === 'ready' ? searchState.value.ranking : undefined,
})

watch(
  [() => filters.value.query, searchRetry],
  ([query], previous, onCleanup) => {
    if (!query) {
      searchState.value = { kind: 'ready' }
      return
    }

    // Warm queries render in time for navigation to restore link focus and the graph viewport.
    const ranking = projectSearch.searchReady(query)
    if (ranking) {
      searchState.value = { kind: 'ready', ranking }
      return
    }

    const allowReload = previous[0] === query && searchState.value.kind === 'error'
    let active = true
    onCleanup(() => { active = false })
    searchState.value = { kind: 'pending' }
    void projectSearch.search(query).then(
      (ranking) => {
        if (active) searchState.value = { kind: 'ready', ranking }
      },
      () => {
        if (active) searchState.value = { kind: 'error', allowReload }
      },
    )
  },
  { immediate: true, flush: 'sync' },
)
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

function retrySearch() {
  controls.value?.focusSearch()
  searchRetry.value += 1
}

function reloadPage() {
  window.location.reload()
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
        :show-clear="searchState.kind === 'ready' && results.hasActiveFilters && results.count > 0"
        @change-text="setText"
        @change-sort="setSort"
        @toggle-filter="changeFilter"
        @disclosure-change="updateFiltersDisclosure"
        @clear="clearFilters"
      />

      <div class="project-results">
        <p v-if="searchState.kind === 'ready'" class="project-count" role="status">{{ countLabel }}</p>
        <Skeleton v-if="searchState.kind === 'pending'" label="Loading project results" layout="list" />
        <ErrorState
          v-else-if="searchState.kind === 'error'"
          title="Project search could not load"
          description="Try searching again or clear the filters to browse all projects."
        >
          <ActionButton variant="secondary" @click="retrySearch">Retry search</ActionButton>
          <ActionButton variant="quiet" @click="clearFilters">Clear filters</ActionButton>
          <ActionButton v-if="searchState.allowReload" variant="quiet" @click="reloadPage">Reload page</ActionButton>
        </ErrorState>
        <EmptyState
          v-else-if="results.hasActiveFilters && !results.count"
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

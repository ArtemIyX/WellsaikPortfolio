<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import { catalog } from '@/domain/content/catalog'
import { getProjectSummary } from '@/domain/content/selectors'
import { limitProjectQueryInput, projectQueryMaxCodePoints, serializeProjectQuery } from '@/router/project-query'
import { routeForProject, routeForWorkspace } from '@/router/routes'
import ActionButton from '@/ui/ActionButton.vue'
import BaseDialog from '@/ui/BaseDialog.vue'
import Skeleton from '@/ui/Skeleton.vue'
import { useShellSearch } from './useShellSearch'

const resultLimit = 20
const suggestionLimit = 6
const open = defineModel<boolean>('open', { required: true })
const route = useRoute()
const router = useRouter()
const input = useTemplateRef<HTMLInputElement>('search')
const resultsList = useTemplateRef<HTMLUListElement>('results')
const excerptId = useId()
const category = ref('')
const selectedId = ref<string>()
const categories = [...catalog.categories].sort((a, b) => a.order - b.order)
const { text, query, state, retry, stop } = useShellSearch(open, () => route.fullPath)

const clearable = computed(() => Boolean(text.value || category.value))
const inCategory = (categoryIds: readonly string[]) =>
  !category.value || categoryIds.includes(category.value)

const featured = computed(() => catalog.profile.featuredProjectIds.flatMap((id) => {
  const project = getProjectSummary(id)
  return project && inCategory(project.categoryIds) ? [project] : []
}))
const suggestions = computed(() => {
  const projects = featured.value.length
    ? featured.value
    : catalog.projects.filter((project) => inCategory(project.categoryIds))
  return projects.slice(0, suggestionLimit).map(({ id, title }) => ({ id, title }))
})
const matches = computed(() => state.value.kind === 'ready'
  ? state.value.response.hits.flatMap(({ id, excerpt }) => {
    const project = getProjectSummary(id)
    return project && inCategory(project.categoryIds) ? [{ id, title: project.title, excerpt }] : []
  })
  : [])
const results = computed<readonly { id: string; title: string; excerpt?: string }[]>(() =>
  query.value ? matches.value.slice(0, resultLimit) : suggestions.value,
)
const selected = computed(() => results.value.find(({ id }) => id === selectedId.value))
const countText = computed(() =>
  matches.value.length === 1 ? '1 project found' : `${matches.value.length} projects found`,
)
const explorerLocation = computed(() => routeForWorkspace('projects', serializeProjectQuery({
  view: 'explorer',
  sort: 'featured',
  query: text.value,
  categoryIds: category.value ? [category.value] : [],
  technologyIds: [],
  kinds: [],
  statuses: [],
})))

watch([category, results], () => { selectedId.value = undefined }, { flush: 'sync' })
watch(open, (active) => {
  if (active) return
  text.value = ''
  category.value = ''
})
watch(() => route.fullPath, close, { flush: 'sync' })

function close() {
  stop()
  open.value = false
}

function updateText(event: Event) {
  const field = event.target
  if (!(field instanceof HTMLInputElement) || (event instanceof InputEvent && event.isComposing)) return

  const admitted = limitProjectQueryInput(field.value)
  if (field.value !== admitted) field.value = admitted
  text.value = admitted
}

function clear() {
  input.value?.focus({ preventScroll: true })
  text.value = ''
  category.value = ''
}

function retrySearch() {
  input.value?.focus({ preventScroll: true })
  retry()
}

function reloadPage() {
  window.location.reload()
}

async function navigateTo(to: RouteLocationRaw) {
  const origin = route.fullPath
  const destination = router.resolve(to)
  close()
  await nextTick()
  if (route.fullPath !== origin) return
  if (destination.fullPath === origin && destination.name === 'project') {
    document.querySelector<HTMLElement>('#main-content h1')?.focus({ preventScroll: true })
    return
  }
  // The navigation store observes router failures and supplies the workspace retry.
  await router.push(to).catch(() => undefined)
}

function followLink(event: MouseEvent, to: RouteLocationRaw) {
  if (
    event.defaultPrevented || event.button !== 0 ||
    event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
  ) return

  event.preventDefault()
  void navigateTo(to)
}

function selectResult(direction: 1 | -1) {
  const count = results.value.length
  if (!count) return

  const current = results.value.findIndex(({ id }) => id === selectedId.value)
  const next = current === -1 ? (direction === 1 ? 0 : count - 1) : (current + direction + count) % count
  selectedId.value = results.value[next]?.id
  resultsList.value?.children.item(next)?.scrollIntoView?.({ block: 'nearest' })
}

function wrapDialogTab(event: KeyboardEvent) {
  const dialog = event.currentTarget
  if (
    event.key !== 'Tab' || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
    !(dialog instanceof HTMLDialogElement) || !dialog.open
  ) return

  const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
    'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled)',
  )).filter((element) => element.tabIndex >= 0 && element.getClientRects().length > 0)
  const count = focusable.length
  if (!count) return

  // WebKit can skip anchors in the default tab order. Keep real result links in
  // the dialog's keyboard sequence on every engine.
  const current = focusable.findIndex((element) => element === event.target)
  const direction = event.shiftKey ? -1 : 1
  const next = current === -1
    ? (event.shiftKey ? count - 1 : 0)
    : (current + direction + count) % count

  event.preventDefault()
  focusable[next]?.focus()
}

function onSearchKey(event: KeyboardEvent) {
  if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return

  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (!results.value.length) return
    event.preventDefault()
    selectResult(event.key === 'ArrowDown' ? 1 : -1)
  } else if (event.key === 'Enter') {
    const result = selected.value ?? results.value[0]
    if (!result) return
    event.preventDefault()
    void navigateTo(routeForProject(result.id))
  }
}
</script>

<template>
  <BaseDialog v-model:open="open" title="Search projects" @keydown="wrapDialogTab">
    <div class="search-fields">
      <label class="field">
        <span>Project title, topic or technology</span>
        <input
          ref="search"
          :value="text"
          type="search"
          :maxlength="projectQueryMaxCodePoints * 2"
          data-dialog-initial-focus
          autocomplete="off"
          @input="updateText"
          @compositionend="updateText"
          @keydown="onSearchKey"
        >
      </label>
      <label v-if="categories.length" class="field">
        <span>Category</span>
        <select v-model="category">
          <option value="">All categories</option>
          <option v-for="item in categories" :key="item.id" :value="item.id">{{ item.label }}</option>
        </select>
      </label>
    </div>

    <ActionButton v-if="clearable" class="clear-search" variant="quiet" @click="clear">
      Clear search
    </ActionButton>

    <Skeleton v-if="state.kind === 'pending'" label="Loading search results" layout="list" class="search-pending" />
    <div v-else-if="state.kind === 'error'" class="search-error">
      <p class="search-notice" role="alert">Search unavailable</p>
      <div class="search-recovery">
        <ActionButton @click="retrySearch">Retry</ActionButton>
        <ActionButton v-if="state.failures > 1" variant="quiet" @click="reloadPage">Reload page</ActionButton>
      </div>
    </div>

    <p
      class="result-count"
      :class="{ 'visually-hidden': state.kind !== 'ready' }"
      :role="state.kind === 'ready' ? 'status' : undefined"
      aria-live="polite"
    >{{ state.kind === 'ready' ? countText : '' }}</p>
    <p class="visually-hidden" aria-live="polite">{{ selected?.title }}</p>

    <h3 v-if="!query && results.length" class="suggestion-heading">
      {{ featured.length ? 'Featured projects' : 'Suggested projects' }}
    </h3>
    <ul v-if="results.length" ref="results" class="results">
      <li v-for="result in results" :key="result.id">
        <RouterLink :to="routeForProject(result.id)" custom v-slot="{ href }">
          <a
            class="result-link"
            :href="href"
            :aria-label="result.title"
            :aria-describedby="result.excerpt ? `${excerptId}-${result.id}` : undefined"
            :data-selected="result.id === selectedId"
            @click="followLink($event, routeForProject(result.id))"
          >
            <span class="result-title">{{ result.title }}</span>
            <span v-if="result.excerpt" :id="`${excerptId}-${result.id}`" class="result-excerpt">{{ result.excerpt }}</span>
          </a>
        </RouterLink>
      </li>
    </ul>
    <p v-else-if="state.kind === 'ready'" class="search-notice">No projects match your search.</p>
    <p v-else-if="!query" class="search-notice">No projects in this category.</p>

    <RouterLink v-if="results.length" :to="explorerLocation" custom v-slot="{ href }">
      <a class="explorer-link" :href="href" @click="followLink($event, explorerLocation)">
        {{ query ? 'View all results' : 'Browse projects' }}
      </a>
    </RouterLink>
  </BaseDialog>
</template>

<style scoped src="./ShellSearch.css"></style>
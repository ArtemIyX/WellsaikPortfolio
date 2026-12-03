<script setup lang="ts">
import { computed, useId, useTemplateRef } from 'vue'
import {
  limitProjectQueryInput,
  projectQueryMaxCodePoints,
  type ProjectQuery,
  type ProjectSort,
} from '@/router/project-query'
import ActionButton from '@/ui/ActionButton.vue'
import UiIcon from '@/ui/UiIcon.vue'
import { projectFacetGroups, selectedProjectFacets } from './projectFilterChoices'
import type { ProjectFilterDimension, ProjectFilterOptions } from './projectFilters'

const props = defineProps<{
  filters: ProjectQuery
  draftQuery: string
  options: ProjectFilterOptions
  open: boolean
  showClear: boolean
}>()
const emit = defineEmits<{
  'change-text': [value: string]
  'change-sort': [sort: ProjectSort]
  'toggle-filter': [key: ProjectFilterDimension, id: string]
  'disclosure-change': [open: boolean]
  clear: []
}>()

const sorts = [
  { id: 'featured', label: 'Featured order' },
  { id: 'title-asc', label: 'Title A to Z' },
  { id: 'recent', label: 'Recent' },
] as const

const id = useId()
const search = useTemplateRef<HTMLInputElement>('search')
const groups = computed(() => projectFacetGroups(props.options))
const selected = computed(() => selectedProjectFacets(props.filters, groups.value))

function setText(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement) || (event instanceof InputEvent && event.isComposing)) return

  const admitted = limitProjectQueryInput(input.value)
  if (input.value !== admitted) input.value = admitted
  emit('change-text', admitted)
}

function syncDisclosure(event: Event) {
  const details = event.currentTarget
  if (details instanceof HTMLDetailsElement && details.open !== props.open) {
    emit('disclosure-change', details.open)
  }
}

function setSort(event: Event) {
  if (!(event.target instanceof HTMLSelectElement)) return
  const value = event.target.value
  const sort = sorts.find(({ id }) => id === value)
  if (sort) emit('change-sort', sort.id)
}

function isSelected(key: ProjectFilterDimension, id: string) {
  const values: readonly string[] = props.filters[key]
  return values.includes(id)
}

function focusSearch() {
  search.value?.focus({ preventScroll: true })
}

function removeFilter(key: ProjectFilterDimension, id: string) {
  focusSearch()
  emit('toggle-filter', key, id)
}

function removeQuery() {
  focusSearch()
  emit('change-text', '')
}

defineExpose({ focusSearch })
</script>

<template>
  <form class="project-filters" role="search" aria-label="Project filters" @submit.prevent>
    <div class="project-inputs">
      <div class="filter-field">
        <label :for="`${id}-search`">Search projects</label>
        <input
          :id="`${id}-search`"
          ref="search"
          :value="draftQuery"
          type="search"
          :maxlength="projectQueryMaxCodePoints * 2"
          autocomplete="off"
          @input="setText"
          @compositionend="setText"
        >
      </div>
      <div class="filter-field">
        <label :for="`${id}-sort`">Sort projects</label>
        <select :id="`${id}-sort`" :value="filters.sort" @change="setSort">
          <option v-for="sort in sorts" :key="sort.id" :value="sort.id">
            {{ sort.id === 'featured' && filters.query ? 'Relevance' : sort.label }}
          </option>
        </select>
      </div>
    </div>

    <details v-if="groups.length" class="filter-details" :open="open" @toggle="syncDisclosure">
      <summary>Filters</summary>
      <div class="filter-groups">
        <fieldset v-for="group in groups" :key="group.key">
          <legend>{{ group.legend }}</legend>
          <label v-for="choice in group.choices" :key="choice.id" class="filter-choice">
            <input
              type="checkbox"
              :value="choice.id"
              :checked="isSelected(group.key, choice.id)"
              @change="emit('toggle-filter', group.key, choice.id)"
            >
            <span>{{ choice.label }}</span>
          </label>
        </fieldset>
      </div>
    </details>

    <div v-if="selected.length || filters.query" class="filter-selection">
      <ul class="filter-chips" aria-label="Active project filters">
        <li v-if="filters.query">
          <button type="button" class="filter-chip" aria-label="Remove search query" @click="removeQuery">
            <span>{{ filters.query }}</span>
            <UiIcon name="close" />
          </button>
        </li>
        <li v-for="item in selected" :key="item.key + ':' + item.id">
          <button
            type="button"
            class="filter-chip"
            :aria-label="'Remove ' + item.label"
            @click="removeFilter(item.key, item.id)"
          >
            <span>{{ item.label }}</span>
            <UiIcon name="close" />
          </button>
        </li>
      </ul>
      <ActionButton v-if="showClear" variant="quiet" @click="emit('clear')">Clear filters</ActionButton>
    </div>
  </form>
</template>

<style scoped src="./ProjectFilters.css"></style>

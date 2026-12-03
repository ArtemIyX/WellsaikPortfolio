<script setup lang="ts">
import { Handle, Position } from '@xyflow/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { routeForProject } from '@/router/routes'
import type { GraphDetailLevel } from './graphPresentation'
import type { GraphNode } from './graphTypes'

const props = defineProps<{
  item: GraphNode
  detail: GraphDetailLevel
  active: boolean
  dimmed: boolean
}>()
const emit = defineEmits<{
  'select-node': [item: GraphNode]
  'focus-node': [item: GraphNode, event: FocusEvent]
  'open-project': [item: GraphNode]
}>()

const kinds = { category: 'Category', technology: 'Technology', project: 'Project' } as const
const displayLabel = computed(() => props.detail === 'compact' ? props.item.displayLabel : props.item.label)
const categoryCount = computed(() => {
  if (props.item.kind !== 'category') return ''
  const count = props.item.projectCount
  return count + (count === 1 ? ' project' : ' projects')
})
const contextLabel = computed(() => {
  const fullTitle = displayLabel.value === props.item.label ? '' : props.item.label
  return [kinds[props.item.kind], displayLabel.value, categoryCount.value, fullTitle]
    .filter(Boolean).join(' ')
})
const projectLabel = computed(() => {
  const item = props.item
  if (item.kind !== 'project') return item.label
  if (props.detail === 'detail') {
    return [kinds.project, item.label, item.summary, item.technologyLabels.join(' · ')]
      .filter(Boolean).join(' ')
  }
  if (props.detail === 'labels') return kinds.project + ' ' + item.label
  return displayLabel.value === item.label ? item.label : `${displayLabel.value} ${item.label}`
})

function openProject(event: MouseEvent, navigate: (event: MouseEvent) => void) {
  if (
    !event.defaultPrevented && event.button === 0 &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
  ) {
    if (event.currentTarget instanceof HTMLAnchorElement) {
      event.currentTarget.focus({ preventScroll: true })
    }
    emit('open-project', props.item)
  }
  navigate(event)
}
</script>

<template>
  <div
    class="graph-node"
    :data-graph-node-id="item.id"
    :data-kind="item.kind"
    :data-detail="detail"
    :data-active="active"
    :data-dimmed="dimmed"
  >
    <Handle id="in" type="target" :position="Position.Left" :connectable="false" aria-hidden="true" />
    <Handle id="out" type="source" :position="Position.Right" :connectable="false" aria-hidden="true" />
    <RouterLink v-if="item.kind === 'project'" v-slot="{ href, navigate }" :to="routeForProject(item.entityId)" custom>
      <a
        class="node-control nopan"
        :href="href"
        :title="item.label"
        :aria-label="projectLabel"
        :data-focus-key="'graph-project:' + item.entityId"
        @focus="emit('focus-node', item, $event)"
        @click="openProject($event, navigate)"
      >
        <span v-if="detail !== 'compact'" class="node-kind" aria-hidden="true">{{ kinds.project }}</span>
        <span class="node-label">{{ detail === 'compact' ? displayLabel : ' ' + displayLabel }}</span>
        <template v-if="detail === 'detail'">
          <span class="node-preview">{{ ' ' + item.summary }}</span>
          <span v-if="item.technologyLabels.length" class="node-preview">{{ ' ' + item.technologyLabels.join(' · ') }}</span>
        </template>
      </a>
    </RouterLink>
    <button
      v-else
      class="node-control nopan"
      type="button"
      :aria-label="contextLabel"
      :aria-pressed="active"
      :title="item.label"
      @focus="emit('focus-node', item, $event)"
      @click="emit('select-node', item)"
    >
      <span v-if="detail !== 'compact'" class="node-kind" aria-hidden="true">{{ kinds[item.kind] }}</span>
      <span class="node-label">{{ detail === 'compact' ? displayLabel : ' ' + displayLabel }}</span>
      <span v-if="categoryCount" class="node-preview">{{ ' ' + categoryCount }}</span>
    </button>
  </div>
</template>

<style scoped src="./ProjectGraphNode.css"></style>

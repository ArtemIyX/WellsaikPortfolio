<script setup lang="ts">
import { VueFlow } from '@xyflow/vue'
import { computed, useId, useTemplateRef } from 'vue'
import { useNavigation } from '@/app/navigation'
import ActionButton from '@/ui/ActionButton.vue'
import ProjectGraphNode from './ProjectGraphNode.vue'
import { projectGraphModel, toFlowEdges, toFlowNodes } from './graphCanvasModel'
import { filterProjectGraph } from './graphModel'
import { graphMaxZoom } from './graphPresentation'
import type { GraphNode } from './graphTypes'
import { useGraphCamera } from './useGraphCamera'
import '@xyflow/vue/base.css'

const props = defineProps<{ matchingProjectIds: ReadonlySet<string> }>()
const navigation = useNavigation()
const viewport = useTemplateRef<HTMLDivElement>('viewport')
const instructionsId = useId()
const projection = computed(() => filterProjectGraph(projectGraphModel, props.matchingProjectIds))
const nodes = computed(() => toFlowNodes(projection.value))
const selected = computed(() =>
  projection.value.nodes.find(({ id }) => id === navigation.viewState.graphSelectedNodeId),
)
const selectedContext = computed(() => selected.value?.kind === 'project' ? undefined : selected.value)
const connectedProjects = computed(() => {
  const projectIds = projection.value.projectIdsByNode.get(selected.value?.id ?? '') ?? []
  return new Set(projectIds.map((id) => `project:${id}`))
})
const edges = computed(() => toFlowEdges(projection.value, selected.value?.id, connectedProjects.value))
const {
  initialCamera, minimumZoom, detail, compactFontScale, cameraReady, canZoomIn, canZoomOut,
  initialize, updateCamera, moveStart, moveEnd, preserveCamera, zoomBy, fitAll, pan, keepNodeVisible,
} = useGraphCamera(viewport, () => projection.value.nodes)

function isHighlighted(item: GraphNode) {
  return item.id === selected.value?.id || connectedProjects.value.has(item.id)
}

function writeSelection(graphSelectedNodeId?: string) {
  navigation.setViewState({ ...navigation.viewState, graphSelectedNodeId })
}

function selectNode(item: GraphNode) {
  preserveCamera()
  writeSelection(item.id === selected.value?.id ? undefined : item.id)
}

function openProject(item: GraphNode) {
  preserveCamera()
  writeSelection(item.id)
}

function resetGraph() {
  writeSelection()
  void fitAll()
}
</script>

<template>
  <section v-if="nodes.length" class="graph-canvas">
    <div class="graph-controls" role="group" aria-label="Graph camera">
      <ActionButton variant="quiet" :aria-disabled="!canZoomIn" @click="canZoomIn && zoomBy(1.25)">
        Zoom in
      </ActionButton>
      <ActionButton variant="quiet" :aria-disabled="!canZoomOut" @click="canZoomOut && zoomBy(0.8)">
        Zoom out
      </ActionButton>
      <ActionButton :disabled="!cameraReady" @click="fitAll">Fit all</ActionButton>
      <ActionButton variant="quiet" :disabled="!cameraReady" @click="resetGraph">Reset graph</ActionButton>
    </div>

    <p :id="instructionsId" class="visually-hidden">
      Use the arrow keys to pan the focused canvas, or Tab to visit its nodes.
    </p>
    <div
      ref="viewport"
      class="graph-viewport"
      role="region"
      aria-label="Project graph canvas"
      :aria-describedby="instructionsId"
      :style="{ '--graph-compact-factor': compactFontScale }"
      tabindex="0"
      @keydown="pan"
    >
      <VueFlow
        :nodes="nodes"
        :edges="edges"
        :pro-options="{ hideAttribution: true }"
        :default-viewport="initialCamera"
        :min-zoom="minimumZoom"
        :max-zoom="graphMaxZoom"
        :nodes-draggable="false"
        :nodes-connectable="false"
        :nodes-focusable="false"
        :edges-focusable="false"
        :edges-reconnectable="false"
        :elements-selectable="false"
        :connect-on-click="false"
        :selection-on-drag="false"
        :disable-keyboard-a11y="true"
        :auto-pan-on-node-focus="false"
        :pan-on-drag="true"
        :pan-on-scroll="false"
        :zoom-on-scroll="false"
        :zoom-on-double-click="false"
        :zoom-on-pinch="true"
        :prevent-scrolling="false"
        :zoom-activation-key-code="null"
        :pan-activation-key-code="null"
        :delete-key-code="null"
        :pane-drag-threshold="4"
        @init="initialize"
        @viewport-change="updateCamera"
        @move-start="moveStart"
        @move-end="moveEnd"
      >
        <template #node-portfolio="{ data }">
          <ProjectGraphNode
            v-if="data?.item"
            :item="data.item"
            :detail="detail"
            :active="isHighlighted(data.item)"
            :dimmed="Boolean(selected) && !isHighlighted(data.item)"
            @focus-node="keepNodeVisible"
            @select-node="selectNode"
            @open-project="openProject"
          />
        </template>
      </VueFlow>
    </div>
    <p v-if="projection.aggregate" class="graph-summary">
      The canvas groups {{ projection.matchingProjectCount }} projects by category.
      <span v-if="projection.omittedCategoryCount">
        {{ projection.omittedCategoryCount }}
        {{ projection.omittedCategoryCount === 1 ? 'category exceeds' : 'categories exceed' }}
        the canvas limit. The results list includes every matching project.
      </span>
    </p>
    <p class="graph-summary" :class="{ 'visually-hidden': !selectedContext }" role="status">
      <template v-if="selectedContext">
        {{ selectedContext.projectCount }}
        {{ selectedContext.projectCount === 1 ? 'project connects' : 'projects connect' }} to {{ selectedContext.label }}.
      </template>
    </p>
  </section>
</template>

<style scoped src="./ProjectGraphCanvas.css"></style>
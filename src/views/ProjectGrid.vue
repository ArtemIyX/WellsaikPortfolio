<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch, type CSSProperties } from 'vue'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import { packProjectTiles, projectTileDimensions } from '@/features/projects/packProjectTiles'
import { projectTileKind, projectTileKinds } from '@/features/projects/projectTileKind'
import ProjectTile from './ProjectTile.vue'

const props = defineProps<{ projects: readonly ProjectSummary[] }>()
const orientationOrder = { landscape: 0, portrait: 2 }

const projectsByWeight = computed(() => [...props.projects].sort((a, b) => {
  const weightDifference = (b.gridImportance ?? 1) - (a.gridImportance ?? 1)
  const orientationA = a.gridOrientation ? orientationOrder[a.gridOrientation] : 1
  const orientationB = b.gridOrientation ? orientationOrder[b.gridOrientation] : 1
  return weightDifference || orientationA - orientationB
}))
const dimensions = computed(() => projectsByWeight.value.map((project) =>
  projectTileDimensions(project.gridImportance ?? 1, project.gridOrientation),
))
const fallbackStyle = computed<CSSProperties>(() => ({
  '--max-tile-width-factor': Math.max(1, ...dimensions.value.map(({ width }) => width)),
}))
const types = computed(() => new Set(props.projects.map(({ kind }) => projectTileKind[kind])))

const grid = useTemplateRef<HTMLElement>('grid')
const size = shallowRef({ width: 0, rem: 16 })

watch(grid, (element, _previous, onCleanup) => {
  if (!element || typeof ResizeObserver === 'undefined') return
  const measure = () => {
    const width = element.clientWidth
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    if (width !== size.value.width || rem !== size.value.rem) {
      size.value = { width, rem }
    }
  }
  measure()
  const observer = new ResizeObserver(measure)
  observer.observe(element)
  window.addEventListener('resize', measure, { passive: true })
  onCleanup(() => {
    observer.disconnect()
    window.removeEventListener('resize', measure)
  })
}, { flush: 'post' })

const treemap = computed(() => {
  const { width, rem } = size.value
  const layout = packProjectTiles(dimensions.value, width, 8.5 * rem)
  if (!layout) return undefined
  const { height, rects } = layout

  const percentage = (value: number, axis: number) => value / axis * 100 + '%'
  const gridStyle: CSSProperties = { blockSize: height / rem + 'rem' }
  const styles: CSSProperties[] = rects.map((rect) => ({
    insetInlineStart: percentage(rect.x, width),
    insetBlockStart: percentage(rect.y, height),
    inlineSize: percentage(rect.width, width),
    blockSize: percentage(rect.height, height),
  }))
  return { gridStyle, styles }
})
</script>

<template>
  <div class="grid-view">
    <ul class="project-legend" role="list" aria-label="Project types">
      <template v-for="(label, kind) in projectTileKinds" :key="kind">
        <li v-if="types.has(kind)" :data-project-kind="kind">{{ label }}</li>
      </template>
    </ul>
    <ul
      ref="grid"
      class="project-grid"
      role="list"
      :data-packed="treemap ? '' : undefined"
      :style="treemap?.gridStyle ?? fallbackStyle"
    >
      <li
        v-for="(project, index) in projectsByWeight"
        :key="project.id"
        class="tile-cell"
        :data-orientation="project.gridOrientation"
        :style="treemap?.styles[index] ?? {
          '--tile-width-factor': dimensions[index]?.width,
          '--tile-height-factor': dimensions[index]?.height,
        }"
      >
        <ProjectTile :project="project" />
      </li>
    </ul>
  </div>
</template>

<style scoped src="./ProjectGrid.css"></style>

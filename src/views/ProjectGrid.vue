<script setup lang="ts">
import { computed, shallowRef, useTemplateRef, watch, type CSSProperties } from 'vue'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import { matchesTileOrientation, packProjectTiles } from '@/features/projects/packProjectTiles'
import { projectTileKind, projectTileKinds } from '@/features/projects/projectTileKind'
import ProjectTile from './ProjectTile.vue'

const props = defineProps<{ projects: readonly ProjectSummary[] }>()
const projectsByWeight = computed(() => [...props.projects]
  .sort((a, b) => (b.gridImportance ?? 1) - (a.gridImportance ?? 1)))
const types = computed(() => new Set(props.projects.map(({ kind }) => projectTileKind[kind])))

const grid = useTemplateRef<HTMLElement>('grid')
const size = shallowRef({ width: 0, viewportHeight: 0, rem: 16 })

watch(grid, (element, _previous, onCleanup) => {
  if (!element || typeof ResizeObserver === 'undefined') return
  const measure = () => {
    const width = element.clientWidth
    const viewportHeight = window.innerHeight
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    if (width !== size.value.width || viewportHeight !== size.value.viewportHeight || rem !== size.value.rem) {
      size.value = { width, viewportHeight, rem }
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
  const { width, viewportHeight, rem } = size.value
  const projects = projectsByWeight.value
  if (width < 54 * rem || !projects.length) return undefined

  const height = projects.length > 8
    ? Math.max(43 * rem, Math.min(60 * rem, viewportHeight * 0.78))
    : Math.max(20 * rem, Math.min(44 * rem, width * 0.46))
  const weights = projects.map(({ gridImportance }) => 2 ** ((gridImportance ?? 1) - 1))
  const orientations = projects.map(({ gridOrientation }) => gridOrientation)
  const rects = packProjectTiles(weights, width, height, orientations)
  if (rects.some((rect, index) =>
    rect.width < 5.5 * rem ||
    rect.height < 4.5 * rem ||
    !matchesTileOrientation(rect.width, rect.height, orientations[index]),
  )) return undefined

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
      :style="treemap?.gridStyle"
    >
      <li
        v-for="(project, index) in projectsByWeight"
        :key="project.id"
        class="tile-cell"
        :data-importance="project.gridImportance ?? 1"
        :data-orientation="project.gridOrientation"
        :style="treemap?.styles[index]"
      >
        <ProjectTile :project="project" />
      </li>
    </ul>
  </div>
</template>

<style scoped src="./ProjectGrid.css"></style>

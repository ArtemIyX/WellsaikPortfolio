<script setup lang="ts">
import { computed, nextTick, useId, useTemplateRef, watch } from 'vue'
import ActionButton from '@/ui/ActionButton.vue'
import { getTimelineTicks, monthFraction, type MonthRange, type TimelineItem, type TimelineModel } from './timelineMath'
import { useTimelineViewport, type TimelineViewport } from './useTimelineViewport'

const props = defineProps<{
  model: TimelineModel
  selectedRoleId?: string
  viewport?: TimelineViewport
}>()
const emit = defineEmits<{
  'select-role': [roleId: string]
  'viewport-change': [viewport: TimelineViewport]
}>()

const id = useId()
const timeline = useTemplateRef<HTMLElement>('timeline')
const scroller = useTemplateRef<HTMLDivElement>('timeline-scroller')
const {
  zoom, canZoomIn, canZoomOut, visibleTickCount, width, rootFontSize, publish, changeZoom, fit, pan,
} = useTimelineViewport(
  scroller,
  () => props.viewport,
  (viewport) => emit('viewport-change', viewport),
)

function percentage(fraction: number) {
  return `${fraction * 100}%`
}

function position(month: number, range: MonthRange = props.model) {
  return percentage(monthFraction(month, range))
}

function segment(item: MonthRange, range: MonthRange) {
  return {
    '--segment-start': position(item.start, range),
    '--segment-width': percentage(monthFraction(item.end, range) - monthFraction(item.start, range)),
  }
}

function markerLabel(item: TimelineItem, compact = false) {
  const kind = item.kind === 'project' ? 'Project' : 'Role'
  const detail = compact ? `${item.studioName}, ${item.periodLabel}` : item.periodLabel
  const studio = compact ? '' : `. ${item.studioName}`
  const uncertainty = item.startUncertain || item.endUncertain ? '. Year-only dates are approximate.' : ''
  return `${kind}: ${item.title} ${detail}${studio}${uncertainty}`
}

function selectionControl(item: TimelineItem, compact = false) {
  return {
    type: 'button' as const,
    'data-timeline-control': item.id,
    'aria-label': markerLabel(item, compact),
    'aria-pressed': props.selectedRoleId === item.roleId,
    onClick: () => emit('select-role', item.roleId),
  }
}

const ticks = computed(() => getTimelineTicks(
  props.model,
  (props.model.end - props.model.start) / zoom.value,
  visibleTickCount.value,
))
const hasRoles = computed(() => props.model.items.some(({ kind }) => kind === 'role'))
const hasProjects = computed(() => props.model.items.some(({ kind }) => kind === 'project'))
const hasUncertainty = computed(() => props.model.items.some((item) => item.startUncertain || item.endUncertain))
const compactItems = computed(() => {
  const chartWidth = width.value * zoom.value
  const labelWidth = rootFontSize.value * 7.5
  return props.model.items.filter((item) => {
    const duration = monthFraction(item.end, props.model) - monthFraction(item.start, props.model)
    return chartWidth * duration < labelWidth
  })
})
const compactIds = computed(() => new Set(compactItems.value.map(({ id }) => id)))

watch(compactIds, async (next, previous) => {
  const focused = document.activeElement
  if (!(focused instanceof HTMLButtonElement) || !timeline.value?.contains(focused)) return
  const itemId = focused.dataset.timelineControl
  if (!itemId || next.has(itemId) === previous.has(itemId)) return

  await nextTick()
  if (document.activeElement !== focused && document.activeElement !== document.body) return
  const controls = timeline.value?.querySelectorAll<HTMLButtonElement>('[data-timeline-control]')
  Array.from(controls ?? []).find((control) => control.dataset.timelineControl === itemId)?.focus()
})
</script>

<template>
  <section v-if="model.items.length" ref="timeline" class="career-timeline" :aria-labelledby="`${id}-heading`">
    <header class="timeline-header">
      <h2 :id="`${id}-heading`">Employment timeline</h2>
      <div class="timeline-actions" role="group" aria-label="Timeline zoom">
        <ActionButton variant="secondary" :aria-disabled="!canZoomOut || undefined" @click="changeZoom(-1)">
          Zoom out
        </ActionButton>
        <ActionButton variant="secondary" :aria-disabled="!canZoomIn || undefined" @click="changeZoom(1)">
          Zoom in
        </ActionButton>
        <ActionButton variant="quiet" @click="fit">Fit timeline</ActionButton>
      </div>
    </header>

    <p :id="`${id}-instructions`" class="visually-hidden">
      Use Left and Right while the chart has focus to pan. Select an entry to move to its role below.
    </p>

    <div
      ref="timeline-scroller"
      class="timeline-scroller"
      role="region"
      aria-label="Employment timeline chart"
      :aria-describedby="`${id}-instructions`"
      tabindex="0"
      @scroll.passive="publish"
      @keydown="pan"
    >
      <div class="timeline-track" :style="{ inlineSize: percentage(zoom) }">
        <div class="timeline-axis" aria-hidden="true">
          <span
            v-for="tick in ticks"
            :key="tick.month"
            class="timeline-tick"
            :style="{ '--tick-start': position(tick.month) }"
          >{{ tick.label }}</span>
        </div>

        <div class="timeline-plot" :style="{ '--lane-count': model.laneCount }">
          <span
            v-for="tick in ticks"
            :key="tick.month"
            class="timeline-rule"
            :data-granularity="tick.granularity"
            :style="{ insetInlineStart: position(tick.month) }"
            aria-hidden="true"
          ></span>

          <component
            :is="compactIds.has(item.id) ? 'span' : 'button'"
            v-for="item in model.items"
            :key="item.id"
            class="timeline-marker"
            :data-kind="item.kind"
            :data-selected="selectedRoleId === item.roleId"
            :style="{ ...segment(item, model), gridRow: item.lane + 1 }"
            v-bind="compactIds.has(item.id)
              ? { 'aria-hidden': true }
              : { ...selectionControl(item), title: markerLabel(item) }"
          >
            <span
              v-if="item.startUncertain"
              class="timeline-uncertainty"
              :style="segment(item.startUncertain, item)"
              aria-hidden="true"
            ></span>
            <span
              v-if="item.endUncertain"
              class="timeline-uncertainty"
              :style="segment(item.endUncertain, item)"
              aria-hidden="true"
            ></span>
            <span v-if="!compactIds.has(item.id)" class="timeline-marker-label" aria-hidden="true">
              <strong>{{ item.title }}</strong>
              <span>{{ ' ' + item.periodLabel }}</span>
            </span>
          </component>
        </div>
      </div>
    </div>

    <section v-if="compactItems.length" class="timeline-entries" :aria-labelledby="`${id}-entries`">
      <h3 :id="`${id}-entries`">Timeline entries</h3>
      <ul>
        <li v-for="item in compactItems" :key="item.id">
          <button class="timeline-entry" v-bind="selectionControl(item, true)">
            <strong>{{ item.title }}</strong>
            <span>{{ ' ' + item.studioName }}, {{ item.periodLabel }}</span>
          </button>
        </li>
      </ul>
    </section>

    <ul class="timeline-legend" aria-label="Timeline legend">
      <li v-if="hasRoles"><span class="timeline-key timeline-key-role" aria-hidden="true"></span> Employment</li>
      <li v-if="hasProjects"><span class="timeline-key timeline-key-project" aria-hidden="true"></span> Project periods</li>
      <li v-if="hasUncertainty"><span class="timeline-key timeline-key-approximate" aria-hidden="true"></span> Approximate year</li>
    </ul>
  </section>
</template>

<style scoped src="./CareerTimeline.css"></style>

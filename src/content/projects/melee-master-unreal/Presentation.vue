<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'
import '@/features/projects/compact-plugin-examples.css'

defineOptions({ name: 'MeleeMasterUnrealPresentation' })
defineProps<CustomPresentationProps>()

const seconds = ref(0.3)
const stages = ['Wind-up', 'Hit phase', 'Recovery'] as const
const stage = computed(() =>
  seconds.value < 0.2 ? 'Wind-up' : seconds.value < 0.4 ? 'Hit phase' : 'Recovery',
)
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-examples plugin-melee-master"
    example-title="Inspect a game attack’s phases"
    example-description="Scrub the example timeline to see where wind-up, hit detection, and recovery sit in one attack."
    workflow="Attack data defines the time before contact, the active hit phase, and the recovery. A hit-path asset supplies the trace data for the game weapon."
    use-case="Tune the feel of different weapons by changing their gameplay data. A designer can adjust timing and hit data for a direction without rewriting the weapon manager."
  >
    <div class="melee">
      <div class="segments" aria-hidden="true">
        <span v-for="label in stages" :key="label" :class="{ 'is-current': label === stage }">
          {{ label }}
        </span>
      </div>
      <label for="attack-time">Example playback position</label>
      <input id="attack-time" v-model.number="seconds" type="range" min="0" max="0.9" step="0.01" />
      <output for="attack-time">{{ seconds.toFixed(2) }} s · {{ stage }}</output>
      <div class="timings">
        <span>0.00–0.20 s</span><span>0.20–0.40 s</span><span>0.40–0.90 s</span>
      </div>
    </div>
  </CompactPluginLayout>
</template>

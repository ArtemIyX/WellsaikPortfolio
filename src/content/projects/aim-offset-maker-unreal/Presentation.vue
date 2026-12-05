<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'
import '@/features/projects/compact-plugin-examples.css'

defineOptions({ name: 'AimOffsetMakerUnrealPresentation' })
defineProps<CustomPresentationProps>()

const directions = [
  { label: 'Up left', frame: 12 },
  { label: 'Up', frame: 16 },
  { label: 'Up right', frame: 20 },
  { label: 'Left', frame: 28 },
  { label: 'Center', frame: 32 },
  { label: 'Right', frame: 36 },
  { label: 'Down left', frame: 44 },
  { label: 'Down', frame: 48 },
  { label: 'Down right', frame: 52 },
] as const
const selectedFrame = ref<number>(32)
const pose = computed(() => directions.find(({ frame }) => frame === selectedFrame.value))
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-examples plugin-aim-offset-maker"
    example-title="Map source frames to aim directions"
    example-description="Choose a direction to inspect its example source frame before generating the pose assets."
    workflow="Open the tool from an Animation Sequence and assign a frame to each direction. It generates one-frame sequences and can apply additive settings and compression before building the Aim Offset."
    use-case="Use it with a source sequence that already contains the directional poses you want. The tool handles the repeated asset setup for each pose."
  >
    <div class="aim">
      <div class="aim-grid" role="group" aria-label="Aim directions">
        <button
          v-for="direction in directions"
          :key="direction.frame"
          type="button"
          class="aim-cell"
          :aria-pressed="selectedFrame === direction.frame"
          @click="selectedFrame = direction.frame"
        >
          {{ direction.label }}
        </button>
      </div>
      <div class="aim-output" aria-live="polite">
        <small>Sample frame</small>
        <strong>{{ selectedFrame }}</strong>
        <p>{{ pose?.label }} pose</p>
      </div>
    </div>
  </CompactPluginLayout>
</template>

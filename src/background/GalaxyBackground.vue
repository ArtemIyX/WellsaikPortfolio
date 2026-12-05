<script setup lang="ts">
import { useTemplateRef } from 'vue'
import type { GalaxyState } from './GalaxyController'
import { useGalaxyBackground } from './useGalaxyBackground'

const props = defineProps<{ prominent: boolean }>()
const emit = defineEmits<{ stateChange: [state: Readonly<GalaxyState>] }>()
const host = useTemplateRef<HTMLDivElement>('host')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const { state, canvasKey, setPaused } = useGalaxyBackground({
  host,
  canvas,
  exposure: () => (props.prominent ? 1 : 0.55),
  onStateChange: (value) => emit('stateChange', value),
})

defineExpose({ setPaused })
</script>

<template>
  <div
    ref="host"
    class="galaxy"
    :class="{ 'galaxy-prominent': prominent, 'galaxy-ready': state?.phase === 'ready' }"
    :data-galaxy-state="state?.phase ?? 'fallback'"
    aria-hidden="true"
    inert
  >
    <div class="fallback"></div>
    <canvas :key="canvasKey" ref="canvas" class="canvas"></canvas>
  </div>
</template>

<style scoped src="./GalaxyBackground.css"></style>

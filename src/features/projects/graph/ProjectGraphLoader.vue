<script setup lang="ts">
import { onBeforeUnmount, onErrorCaptured, onMounted, ref, shallowRef, useTemplateRef } from 'vue'
import ActionButton from '@/ui/ActionButton.vue'
import ErrorState from '@/ui/ErrorState.vue'
import Skeleton from '@/ui/Skeleton.vue'
import { GraphLoadTimeout, loadGraphCanvas, readyGraphCanvas } from './loadGraphCanvas'

defineProps<{ matchingProjectIds: ReadonlySet<string> }>()

const canvas = shallowRef(readyGraphCanvas())
const status = ref<'ready' | 'pending' | 'error'>(canvas.value ? 'ready' : 'pending')
const canReload = ref(false)
const region = useTemplateRef<HTMLElement>('graph-region')
let generation = 0

async function requestCanvas() {
  const request = ++generation
  status.value = 'pending'
  canReload.value = false
  try {
    const next = await loadGraphCanvas()
    if (request !== generation) return
    canvas.value = next
    status.value = 'ready'
  } catch (error) {
    if (request !== generation) return
    // A module fetch rejection can be cached for the life of this document.
    canReload.value = !(error instanceof GraphLoadTimeout)
    status.value = 'error'
  }
}

function retry() {
  region.value?.focus({ preventScroll: true })
  void requestCanvas()
}

function reloadPage() {
  window.location.reload()
}

onMounted(() => {
  if (status.value === 'pending') void requestCanvas()
})
onBeforeUnmount(() => { generation++ })
onErrorCaptured(() => {
  generation++
  status.value = 'error'
  return false
})
</script>

<template>
  <div ref="graph-region" class="graph-region" tabindex="-1">
    <component
      :is="canvas"
      v-if="status === 'ready'"
      :matching-project-ids="matchingProjectIds"
    />
    <Skeleton
      v-else-if="status === 'pending'"
      class="graph-loading"
      label="Loading project graph"
      layout="page"
    />
    <ErrorState
      v-else
      title="Project graph could not load"
      description="Use the matching project links or try loading the graph again."
    >
      <ActionButton variant="secondary" @click="retry">Retry graph</ActionButton>
      <ActionButton v-if="canReload" variant="quiet" @click="reloadPage">Reload page</ActionButton>
    </ErrorState>
  </div>
</template>

<style scoped src="./ProjectGraphLoader.css"></style>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import TechnicalWorkflowLayout from '@/features/projects/TechnicalWorkflowLayout.vue'

defineOptions({ name: 'CursorMasterUnrealPresentation' })
defineProps<CustomPresentationProps>()

const facts = [
  'Unreal Engine 5',
  'Hardware Cursors',
  'PNG Import',
  'Cursor Hotspots',
  'Blueprint API',
]
const sizes = [32, 64, 128]
const stageCount = 3
const activeStage = ref<number>()
const playing = ref(false)
const selected = ref(false)
let motionPreference: MediaQueryList | undefined

function syncMotion() {
  playing.value = !motionPreference?.matches
}

watch(playing, (isPlaying, _previous, onCleanup) => {
  if (!isPlaying) return

  function advance() {
    activeStage.value = ((activeStage.value ?? -1) + 1) % stageCount
  }

  advance()
  const timer = window.setInterval(advance, 2350)
  onCleanup(() => window.clearInterval(timer))
})

onMounted(() => {
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  motionPreference.addEventListener('change', syncMotion)
  syncMotion()
})

onUnmounted(() => motionPreference?.removeEventListener('change', syncMotion))
</script>

<template>
  <TechnicalWorkflowLayout
    :project="project"
    layout="cursor"
    intro="Import PNG cursors in Unreal Editor, store sizes and hotspots, and apply them to Unreal’s cursor types at runtime."
    :facts="facts"
  >
    <section class="workflow" aria-labelledby="cursor-workflow">
      <h2 id="cursor-workflow">From PNG to cursor</h2>

      <ol class="stages" role="list">
        <li class="stage" :data-active="activeStage === 0 || undefined">
          <div class="scene" aria-hidden="true">
            <div class="png"><span class="pointer" />PNG</div>
          </div>
          <div class="stage-copy">
            <h3>Import a PNG</h3>
            <p>Bring in a square cursor image and set its hotspot.</p>
          </div>
        </li>

        <li class="stage" :data-active="activeStage === 1 || undefined">
          <div class="scene">
            <ul class="variants" aria-label="Example cursor sizes">
              <li v-for="size in sizes" :key="size" class="variant">
                <span class="pointer" aria-hidden="true" />{{ size }} px
              </li>
            </ul>
          </div>
          <div class="stage-copy">
            <h3>Store size variants</h3>
            <p>
              Keep different cursor sizes in one asset. Map the asset to a cursor type in a
              collection.
            </p>
          </div>
        </li>

        <li class="stage" :data-active="activeStage === 2 || undefined">
          <div class="scene">
            <button
              type="button"
              class="demo-button"
              :aria-pressed="selected"
              @click="selected = !selected"
            >
              Select unit
            </button>
            <span class="pointer runtime-pointer" aria-hidden="true" />
          </div>
          <div class="stage-copy">
            <h3>Apply in game</h3>
            <p>Apply the collection at runtime. Try the button to see the cursor in use.</p>
          </div>
        </li>
      </ol>
    </section>

    <section class="constraints" aria-labelledby="cursor-constraints">
      <h2 id="cursor-constraints">Runtime constraints</h2>
      <p>
        Slate needs to be initialized and the platform cursor must support creation from an RGBA
        buffer. A collection can return an error while applying a mapping.
      </p>
    </section>
  </TechnicalWorkflowLayout>
</template>

<style scoped src="./presentation.css"></style>

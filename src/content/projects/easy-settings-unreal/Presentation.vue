<script setup lang="ts">
import { ref } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'

defineOptions({ name: 'EasySettingsUnrealPresentation' })
defineProps<CustomPresentationProps>()
const fov = ref(90)
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-easy-settings"
    example-title="Persist a field-of-view setting"
    example-description="The game stores a float under a category and can apply the change immediately."
    workflow="Easy Settings extends Unreal’s game settings with a subsystem for game-specific values. The settings container saves float values by category and can notify your game when a value changes."
    use-case="Use it for field of view, mouse sensitivity, brightness, or volume. The subsystem handles persistence while your game decides how to apply the new value."
  >
    <div class="setting">
      <div>
        <label for="plugin-fov">Field of view</label
        ><input
          type="range"
          min="60"
          max="120"
          id="plugin-fov"
          v-model.number="fov"
          step="5"
        /><output for="plugin-fov">{{ fov }}°</output>
      </div>
      <div class="result">
        <small>Setting container</small><code>FOV = {{ fov.toFixed(1) }}</code>
      </div>
    </div>
  </CompactPluginLayout>
</template>

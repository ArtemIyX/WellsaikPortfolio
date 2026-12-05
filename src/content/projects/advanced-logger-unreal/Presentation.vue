<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'

defineOptions({ name: 'AdvancedLoggerUnrealPresentation' })
defineProps<CustomPresentationProps>()
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-advanced-logger"
    example-title="Trace a failed inventory lookup"
    example-description="The same event can appear as an on-screen message and a console entry."
    workflow="The logging subsystem can write messages to the game screen and console with the calling class as context. Project settings hold the categories, and C++ macros provide shortcuts for messages, warnings, and errors."
    use-case="Use it when debugging a gameplay event in Play in Editor. A warning on screen is visible while you reproduce the issue, and the console entry gives you context to inspect afterward."
  >
    <div class="logger">
      <div>
        <small>On-screen</small>
        <p class="toast">Inventory item was missing</p>
      </div>
      <div>
        <small>Console</small>
        <p>
          <code
            ><span class="warn">Warning</span> · BP_Inventory<br />Inventory item was missing</code
          >
        </p>
      </div>
    </div>
  </CompactPluginLayout>
</template>

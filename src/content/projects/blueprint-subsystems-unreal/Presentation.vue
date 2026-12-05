<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'

defineOptions({ name: 'BlueprintSubsystemsUnrealPresentation' })
defineProps<CustomPresentationProps>()
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-blueprint-subsystems"
    example-title="Register a quest journal"
    example-description="Create a Blueprint based on the provided UObject class, add it to the active list, then retrieve it at runtime."
    workflow="Create a Blueprint based on the plugin’s subsystem base class and add it to the active list in project settings. The registered class can then be retrieved with Get Subsystem."
    use-case="Use it for shared Blueprint services such as a quest journal. Actors and widgets can retrieve the same service when they need it instead of each owning a separate copy."
  >
    <ol class="registration">
      <li><strong>Create the class</strong><code>BP_QuestJournal</code></li>
      <li><strong>Add to the active list</strong><span>Project settings</span></li>
      <li><strong>Retrieve at runtime</strong><code>Get Subsystem → Quest Journal</code></li>
    </ol>
  </CompactPluginLayout>
</template>

<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'

defineOptions({ name: 'BlueprintCompileUnrealPresentation' })
defineProps<CustomPresentationProps>()
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-blueprint-compile"
    example-title="Catch a broken Blueprint reference"
    example-description="The batch result points to the affected asset so you can open it and fix the error."
    workflow="Run one editor action to compile all Blueprints in the project. The compiler output brings individual errors and messages into a single pass so you can see which assets need attention."
    use-case="Use it after renaming a C++ function or changing its parameters. A Blueprint that still calls the old signature can surface in the batch even if you have not opened that asset recently."
  >
    <table>
      <thead>
        <tr>
          <th>Blueprint</th>
          <th>Compile result</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>BP_Player</td>
          <td class="ok">Compiled</td>
        </tr>
        <tr>
          <td>BP_Pickup</td>
          <td class="ok">Compiled</td>
        </tr>
        <tr>
          <td>BP_Inventory</td>
          <td class="warn">Missing function reference</td>
        </tr>
      </tbody>
    </table>
  </CompactPluginLayout>
</template>

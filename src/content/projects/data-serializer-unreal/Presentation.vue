<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'

defineOptions({ name: 'DataSerializerUnrealPresentation' })
defineProps<CustomPresentationProps>()
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-data-serializer"
    example-title="Save an inventory count"
    example-description="Write the item and quantity, then read the same fields back in the same order."
    workflow="The plugin exposes serializer and deserializer objects to Blueprint and C++. Write values in a known order, then use the corresponding reads to rebuild the original data."
    use-case="Use it when game data has a structure you want to control. For an inventory map, you can write the entry count, then store each item ID and quantity as a pair."
  >
    <div class="codec">
      <div>
        <small>Before serialization</small>
        <p>Item <strong>Health Potion</strong></p>
        <p>Quantity <strong>3</strong></p>
      </div>
      <div class="codec-stream">
        <small>Field order</small><code><span>String</span> Health Potion</code
        ><code><span>Integer</span> 3</code>
      </div>
      <div>
        <small>After deserialization</small>
        <p>Item <strong>Health Potion</strong></p>
        <p>Quantity <strong>3</strong></p>
      </div>
    </div>
  </CompactPluginLayout>
</template>

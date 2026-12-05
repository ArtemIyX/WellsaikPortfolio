<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'
import '@/features/projects/compact-plugin-examples.css'

defineOptions({ name: 'FragmentedInventoryUnrealPresentation' })
defineProps<CustomPresentationProps>()
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-examples plugin-fragmented-inventory"
    example-title="Compose an inventory item"
    example-description="A potion uses the Stackable fragment. Its current quantity belongs to the inventory entry."
    workflow="Item definition assets describe what an item can do. Fragments add capabilities, while slot rules determine where an item can go. The inventory replicates through Fast Array Serialization."
    use-case="Reuse a fragment across several items and give each definition its own settings. UI code can listen to Blueprint delegates and update the affected slot."
  >
    <div class="inventory">
      <div class="item">
        <small>Item definition</small><strong>Health Potion</strong>
        <dl>
          <div>
            <dt>Fragment</dt>
            <dd>Stackable</dd>
          </div>
          <div>
            <dt>Max stack</dt>
            <dd>10</dd>
          </div>
        </dl>
      </div>
      <div class="slots">
        <small>Example inventory slots</small>
        <ul>
          <li class="occupied"><span>Potion</span><strong>×3</strong></li>
          <li>Empty</li>
          <li>Empty</li>
          <li>Empty</li>
        </ul>
        <p>Quantity is stored on the runtime entry.</p>
      </div>
    </div>
  </CompactPluginLayout>
</template>

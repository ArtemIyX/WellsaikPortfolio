<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'
import '@/features/projects/compact-plugin-examples.css'

defineOptions({ name: 'SignalHubUnrealPresentation' })
defineProps<CustomPresentationProps>()
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-examples plugin-signal-hub"
    example-title="Publish to one exact channel"
    example-description="The example signal reaches subscribers with the matching key and payload type."
    workflow="A channel pairs an exact key with one payload type. The hub manages subscription lifetimes and can queue work from worker threads for ordered delivery."
    use-case="Publish a local inventory change to interested UI and gameplay systems. Each game instance has its own subscriptions, so network replication is handled separately."
  >
    <div class="signal" role="group" aria-label="Example typed signal routing">
      <div>
        <small>Publisher</small><strong>Inventory</strong><code>Inventory.Changed</code
        ><span>InventoryChange payload</span>
      </div>
      <div class="signal-channel">
        <small>Signal Hub</small><strong>Exact match</strong><span>Key + payload type</span>
      </div>
      <ul>
        <li><strong>Inventory HUD</strong><span>Receives update</span></li>
        <li><strong>Quest tracker</strong><span>Receives update</span></li>
        <li><strong>Equipment panel</strong><span>Different key</span></li>
      </ul>
    </div>
  </CompactPluginLayout>
</template>

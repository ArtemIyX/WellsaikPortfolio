<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'

defineOptions({ name: 'ReplicatedObjectUnrealPresentation' })
defineProps<CustomPresentationProps>()
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-replicated-object"
    example-title="Sync an inventory item"
    example-description="The owning actor replicates the reference and the subobject’s data from server to client."
    workflow="A networking-enabled UObject holds the data. Its owning actor replicates the reference and the subobject’s fields, so clients can receive changes through the actor’s replication channel."
    use-case="An inventory item can hold its quantity and other replicated fields in a lightweight object. The actor owns the inventory and remains responsible for replicating those objects."
  >
    <div class="replica">
      <div class="peer">
        <small>Server actor</small><strong>Inventory item</strong>
        <p>Quantity <b>4</b></p>
      </div>
      <div class="channel">
        <small>Actor channel</small><span aria-hidden="true"></span>
        <p>Object reference · Replicated fields</p>
      </div>
      <div class="peer">
        <small>Client actor</small><strong>Inventory item</strong>
        <p>Quantity <b>4</b></p>
      </div>
    </div>
  </CompactPluginLayout>
</template>

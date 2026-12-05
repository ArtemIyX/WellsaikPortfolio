<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'

defineOptions({ name: 'AdvancedAssetUnrealPresentation' })
defineProps<CustomPresentationProps>()
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-advanced-asset"
    example-title="Identify a potion asset"
    example-description="The asset type and authored name form the ID used by the Asset Manager."
    workflow="Choose an asset type, then set the ID in the asset editor. Together they form the Primary Asset ID that Unreal’s Asset Manager uses after you register the asset type."
    use-case="Tooling for items, abilities, or recipes can use IDs such as Consumable:HealthPotion. A custom icon and short name also make assets easier to spot in the Content Browser."
  >
    <div class="asset">
      <div class="thumb">
        <strong>Health Potion</strong>
      </div>
      <dl>
        <div>
          <dt>Asset type</dt>
          <dd>Consumable</dd>
        </div>
        <div>
          <dt>Asset name</dt>
          <dd>HealthPotion</dd>
        </div>
        <div>
          <dt>Primary asset ID</dt>
          <dd><code>Consumable:HealthPotion</code></dd>
        </div>
      </dl>
    </div>
  </CompactPluginLayout>
</template>

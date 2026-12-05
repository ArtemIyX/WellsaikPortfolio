<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'
import '@/features/projects/compact-plugin-examples.css'

defineOptions({ name: 'ConfigForgeUnrealPresentation' })
defineProps<CustomPresentationProps>()
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-examples plugin-config-forge"
    example-title="One setting, from default to override"
    example-description="This example follows a single value from an authored default to a saved configuration file."
    workflow="Config Forge organizes settings by file, category, and property. Asset-based defaults define the values your project starts with, while saved files capture changes."
    use-case="Use it when game and editor features need structured configuration. Group related settings in the same category and keep the defaults together for review."
  >
    <div class="config">
      <dl>
        <div>
          <dt>File</dt>
          <dd>Gameplay</dd>
        </div>
        <div>
          <dt>Category</dt>
          <dd>Camera</dd>
        </div>
        <div>
          <dt>Property</dt>
          <dd>FieldOfView</dd>
        </div>
        <div>
          <dt>Asset default</dt>
          <dd>90</dd>
        </div>
      </dl>
      <figure>
        <figcaption>Example saved override</figcaption>
        <pre><code><span>[Camera]</span>
FieldOfView=105</code></pre>
      </figure>
    </div>
  </CompactPluginLayout>
</template>

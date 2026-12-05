<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'
import '@/features/projects/compact-plugin-examples.css'

defineOptions({ name: 'AssetBundlerUnrealPresentation' })
defineProps<CustomPresentationProps>()
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-examples plugin-asset-bundler"
    example-title="Preview a character bundle"
    example-description="The skeletal mesh anchors the destination. Review which related assets will join it before moving anything."
    workflow="Start from a skeletal mesh or physics asset. Asset Bundler finds the related skeleton, used materials, and textures. The preview shows the assets and exposes options for moving the physics asset and skeleton."
    use-case="Use it to tidy up an imported character whose textures and materials are scattered across folders. The move supports undo, and the mesh stays where it is."
  >
    <div class="bundler">
      <div>
        <small>Before</small>
        <ul>
          <li><code>Characters/Knight/</code> · Skeletal mesh</li>
          <li><code>Materials/</code> · Knight material</li>
          <li><code>Textures/</code> · Armor textures</li>
          <li><code>Physics/</code> · Knight physics asset</li>
        </ul>
      </div>
      <div>
        <small>Move preview</small><strong>Characters/Knight/</strong>
        <ul class="folder">
          <li>Skeletal mesh <span>Stays in place</span></li>
          <li>Knight material <span>Move</span></li>
          <li>Armor textures <span>Move</span></li>
          <li>Knight physics asset <span>Optional</span></li>
        </ul>
      </div>
    </div>
  </CompactPluginLayout>
</template>

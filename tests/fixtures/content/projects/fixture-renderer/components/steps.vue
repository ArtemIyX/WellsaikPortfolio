<script setup lang="ts">
import type { CustomPresentationProps } from '../../../../../../src/domain/content/document-types'

defineOptions({ name: 'FixturePipelineSteps' })
defineProps<Pick<CustomPresentationProps, 'project' | 'technologies'>>()
</script>

<template>
  <div>
    <p>{{ project.title }} pipeline stages</p>
    <ol aria-label="Fixture pipeline stages">
      <li>Collect geometry</li>
      <li>Render the frame</li>
    </ol>
    <p v-if="technologies.length">{{ technologies.map(({ label }) => label).join(', ') }}</p>
  </div>
</template>

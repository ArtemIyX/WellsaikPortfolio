<script setup lang="ts">
import type { CustomPresentationProps } from '../../../../../src/domain/content/document-types'

defineOptions({ name: 'FixtureVisualizerPresentation' })
defineProps<Pick<CustomPresentationProps, 'project' | 'technologies'>>()
</script>

<template>
  <section>
    <h2>Visualization fixture</h2>
    <p>Custom project content loaded through the generated component registry.</p>
    <p>Presentation for {{ project.title }}.</p>
    <p v-if="technologies.length">{{ technologies.map(({ label }) => label).join(', ') }}</p>
  </section>
</template>

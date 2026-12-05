<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    headingId?: string
    description?: string
    eyebrow?: string
    level?: 1 | 2 | 3
  }>(),
  { level: 1 },
)
</script>

<template>
  <header class="page-heading">
    <p v-if="eyebrow" class="page-heading-eyebrow">{{ eyebrow }}</p>
    <component :is="'h' + level" :id="headingId" :tabindex="level === 1 ? -1 : undefined">
      {{ title }}
    </component>
    <p v-if="description" class="page-heading-description">{{ description }}</p>
    <slot />
  </header>
</template>

<style scoped src="./PageHeading.css"></style>

<script setup lang="ts">
defineProps<{ title: string; description?: string; document?: boolean }>()
</script>

<template>
  <div class="page" :class="{ document }">
    <div v-if="$slots['before-title']" class="page-return">
      <slot name="before-title" />
    </div>
    <header class="page-heading">
      <h1 tabindex="-1">{{ title }}</h1>
      <p v-if="description">{{ description }}</p>
    </header>
    <div v-if="$slots.default" class="page-content">
      <slot />
    </div>
  </div>
</template>

<style scoped src="./WorkspacePage.css"></style>

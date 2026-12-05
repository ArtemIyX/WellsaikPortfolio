<script setup lang="ts">
defineProps<{ title: string; description?: string }>()
</script>

<template>
  <section class="state">
    <div class="state-message" role="alert">
      <h2 class="state-title">{{ title }}</h2>
      <p v-if="description" class="state-description">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="state-actions">
      <slot />
    </div>
  </section>
</template>

<style scoped src="./state.css"></style>

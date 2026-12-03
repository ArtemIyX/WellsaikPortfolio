<script setup lang="ts">
defineProps<{ title: string; description?: string; pageHeading?: boolean }>()
</script>

<template>
  <section class="state">
    <div class="state-message" :role="pageHeading ? undefined : 'alert'">
      <component :is="pageHeading ? 'h1' : 'h2'" class="state-title" :tabindex="pageHeading ? -1 : undefined">
        {{ title }}
      </component>
      <p v-if="description" class="state-description">{{ description }}</p>
    </div>
    <div v-if="$slots.default" class="state-actions">
      <slot />
    </div>
  </section>
</template>

<style scoped src="./state.css"></style>

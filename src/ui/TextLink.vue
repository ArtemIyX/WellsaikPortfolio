<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'

withDefaults(
  defineProps<{
    to?: RouteLocationRaw
    href?: string
    variant?: 'text' | 'primary' | 'secondary' | 'quiet'
    target?: string
  }>(),
  { variant: 'text' },
)
</script>

<template>
  <RouterLink
    v-if="to !== undefined"
    class="control"
    :data-variant="variant"
    :to="to"
    :target="target"
    :rel="target === '_blank' ? 'noopener noreferrer' : undefined"
  >
    <slot />
  </RouterLink>
  <a
    v-else-if="href"
    class="control"
    :data-variant="variant"
    :href="href"
    :target="target"
    :rel="target === '_blank' ? 'noopener noreferrer' : undefined"
  >
    <slot />
  </a>
</template>

<style scoped src="./control.css"></style>

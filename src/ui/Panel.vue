<script setup lang="ts">
defineOptions({ name: 'UiPanel' })

withDefaults(
  defineProps<{ as?: 'div' | 'section' | 'article' | 'aside'; tone?: 'opaque' | 'reading' }>(),
  { as: 'div', tone: 'reading' },
)
</script>

<template>
  <component :is="as" class="panel" :data-tone="tone">
    <slot />
  </component>
</template>

<style scoped src="./Panel.css"></style>

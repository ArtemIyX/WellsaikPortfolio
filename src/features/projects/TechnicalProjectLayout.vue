<script setup lang="ts">
defineProps<{ placeholderColor?: string }>()
</script>

<template>
  <div class="technical-project" :style="{ '--technical-placeholder': placeholderColor }">
    <slot />
  </div>
</template>

<style scoped>
.technical-project {
  min-inline-size: 0;
  line-height: 1.6;
}

.technical-project :deep(:is(h1, h2, h3)) {
  line-height: 1.1;
  letter-spacing: -0.045em;
  overflow-wrap: anywhere;
}

.technical-project :deep(h2) {
  font-size: clamp(1.55rem, 3.2vw, 2.45rem);
}

.technical-project :deep(h3) {
  font-size: clamp(1.12rem, 2.1vw, 1.6rem);
}

.technical-project :deep(.lede) {
  max-inline-size: 62ch;
  color: var(--color-muted);
  font-size: clamp(1.04rem, 2vw, 1.3rem);
}

.technical-project :deep(.eyebrow) {
  color: var(--color-accent);
  font-size: var(--text-sm);
}

.technical-project :deep(.surface) {
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-media);
  background: var(--color-surface);
}

.technical-project :deep(.placeholder) {
  display: block;
  border-radius: var(--radius-media);
  background: var(--technical-placeholder, #233d5b);
}
</style>

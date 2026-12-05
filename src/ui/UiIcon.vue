<script setup lang="ts">
defineProps<{
  name: 'search' | 'close' | 'copy' | 'pause' | 'play'
}>()
</script>

<template>
  <svg
    class="icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <g v-if="name === 'search'">
      <circle cx="10.5" cy="10.5" r="5.5" />
      <path d="m15 15 4 4" />
    </g>
    <path v-else-if="name === 'close'" d="m6 6 12 12M18 6 6 18" />
    <g v-else-if="name === 'copy'">
      <rect x="8" y="8" width="11" height="11" rx="1" />
      <path d="M5 15V5h10" />
    </g>
    <path v-else-if="name === 'pause'" d="M9 5v14m6-14v14" />
    <path v-else d="M8 5v14l11-7z" />
  </svg>
</template>

<style scoped src="./UiIcon.css"></style>

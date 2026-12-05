<script setup lang="ts">
defineProps<{
  name: 'close' | 'copy' | 'file' | 'loading' | 'mail' | 'pause' | 'play'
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
    <path v-if="name === 'close'" d="m6 6 12 12M18 6 6 18" />
    <g v-else-if="name === 'copy'">
      <rect x="8" y="8" width="11" height="11" rx="1" />
      <path d="M5 15V5h10" />
    </g>
    <g v-else-if="name === 'file'">
      <path d="M7 3h7l4 4v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
      <path d="M14 3v5h4M8 12h7m-7 4h7" />
    </g>
    <g v-else-if="name === 'mail'">
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m4 7 8 6 8-6" />
    </g>
    <path v-else-if="name === 'pause'" d="M9 5v14m6-14v14" />
    <path v-else-if="name === 'play'" d="M8 5v14l11-7z" />
    <g v-else fill="currentColor" stroke="none">
      <circle cx="5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
    </g>
  </svg>
</template>

<style scoped src="./UiIcon.css"></style>

<script setup lang="ts">
defineProps<{ title: string; previousTitle?: string }>()
</script>

<template>
  <h1 class="work-title" tabindex="-1">
    <span v-if="previousTitle" class="work-title-previous" :data-title="previousTitle" aria-hidden="true"></span>
    <span class="work-title-current">{{ title }}</span>
  </h1>
</template>

<style scoped src="./WorkTitle.css"></style>

<script setup lang="ts">
defineProps<{ prominent: boolean }>()
</script>

<template>
  <div class="backdrop" :class="{ prominent }" aria-hidden="true"></div>
</template>

<style scoped src="./ShellBackdrop.css"></style>

<script setup lang="ts">
import { catalog } from '@/domain/content/catalog'

defineProps<{ context: string }>()

const location = [catalog.profile.location, catalog.profile.timezone].filter(Boolean).join(' · ')
</script>

<template>
  <footer class="status">
    <div class="status-inner">
      <div class="status-context">
        <span class="context">{{ context }}</span>
        <span v-if="location">{{ location }}</span>
      </div>
    </div>
  </footer>
</template>

<style scoped src="./StatusBar.css"></style>

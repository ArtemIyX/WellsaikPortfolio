<script setup lang="ts">
import { catalog } from '@/domain/content/catalog'

defineProps<{ context: string; motionPaused?: boolean }>()
defineEmits<{ toggleMotion: [] }>()

const location = [catalog.profile.location, catalog.profile.timezone].filter(Boolean).join(' · ')
</script>

<template>
  <footer class="status">
    <div class="status-inner">
      <div class="status-context">
        <span class="context">{{ context }}</span>
        <span v-if="location">{{ location }}</span>
      </div>
      <button
        v-if="motionPaused !== undefined"
        class="motion"
        type="button"
        @click="$emit('toggleMotion')"
      >{{ motionPaused ? 'Resume motion' : 'Pause motion' }}</button>
    </div>
  </footer>
</template>

<style scoped src="./StatusBar.css"></style>

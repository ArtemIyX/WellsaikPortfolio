<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { routeForDocument } from '@/router/routes'
import UiIcon from '@/ui/UiIcon.vue'

defineProps<{
  tabs: readonly {
    key: string
    title: string
    document: { kind: 'project' | 'studio'; id: string }
  }[]
  activeKey?: string
}>()
defineEmits<{ close: [key: string] }>()
</script>

<template>
  <nav class="documents" aria-label="Open documents">
    <ul class="tabs">
      <li v-for="tab in tabs" :key="tab.key" class="tab" :class="{ 'tab-active': activeKey === tab.key }">
        <RouterLink class="tab-link" :to="routeForDocument(tab.document)">{{ tab.title }}</RouterLink>
        <button type="button" class="close" :aria-label="'Close ' + tab.title" @click="$emit('close', tab.key)">
          <UiIcon name="close" />
        </button>
      </li>
    </ul>
  </nav>
</template>

<style scoped src="./DocumentTabs.css"></style>

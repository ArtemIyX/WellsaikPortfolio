<script setup lang="ts">
import type { LinkRef } from '@/domain/content/schema'
import TextLink from '@/ui/TextLink.vue'

withDefaults(defineProps<{ links: readonly LinkRef[]; title?: string }>(), { title: 'Links' })
</script>

<template>
  <section class="links-section">
    <h2>{{ title }}</h2>
    <ul class="links-list">
      <li v-for="(link, index) in links" :key="index">
        <TextLink :href="link.url">{{ link.label }}</TextLink>
        <p v-if="link.description">{{ link.description }}</p>
      </li>
    </ul>
  </section>
</template>

<style scoped src="./ProjectLinks.css"></style>

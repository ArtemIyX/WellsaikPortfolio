<script setup lang="ts">
import { computed } from 'vue'
import { assetRecord, assetUrl } from '@/domain/content/catalog'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import type { EmploymentRole, Studio } from '@/domain/content/schema'
import TextLink from '@/ui/TextLink.vue'

const props = defineProps<{
  project: Readonly<ProjectSummary>
  role?: Readonly<EmploymentRole>
  studio?: Pick<Studio, 'name'>
}>()

const byline = computed(() => [props.studio?.name, props.role?.title].filter(Boolean).join(' · '))
const media = 'projects/coffeee-io-multiplayer-shooter/'
const whitepaperId = media + 'whitepaper.pdf'
const whitepaper = assetRecord(whitepaperId)?.kind === 'pdf' ? assetUrl(whitepaperId) : undefined
</script>

<template>
  <header class="wardefi-hero">
    <div class="hero-copy">
      <h1 tabindex="-1">{{ project.title }}</h1>
      <p v-if="byline" class="byline">{{ byline }}</p>
      <p class="lead">{{ project.summary }}</p>
      <TextLink
        v-if="whitepaper"
        class="whitepaper"
        :href="whitepaper"
        target="_blank"
        variant="secondary"
      >Open whitepaper</TextLink>
    </div>
  </header>
</template>

<style scoped src="./project-header.css"></style>

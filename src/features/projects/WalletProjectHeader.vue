<script setup lang="ts">
import { computed } from 'vue'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import type { EmploymentRole, Studio } from '@/domain/content/schema'
import TextLink from '@/ui/TextLink.vue'
import { formatProjectPeriod } from './project-facts'

const props = defineProps<{
  project: Readonly<ProjectSummary>
  role?: Readonly<EmploymentRole>
  studio?: Pick<Studio, 'name' | 'website'>
}>()

const period = computed(() => formatProjectPeriod(props.project.period ?? props.role?.period))
</script>

<template>
  <header class="wallet-hero">
    <div class="wallet-intro">
      <h1 tabindex="-1">{{ project.title }}</h1>
      <a
        v-if="studio?.website"
        class="wallet-studio"
        :href="studio.website"
        target="_blank"
        rel="noopener noreferrer"
      >{{ studio.name }}</a>
      <p v-else-if="studio" class="wallet-studio">{{ studio.name }}</p>
      <p class="wallet-summary">{{ project.summary }}</p>
      <TextLink
        v-for="link in project.links"
        :key="link.url"
        class="wallet-store"
        :href="link.url"
        target="_blank"
        variant="secondary"
      >{{ link.label }}</TextLink>
      <dl v-if="role || period" class="wallet-details">
        <div v-if="role">
          <dt>Role</dt>
          <dd>{{ role.title }}</dd>
        </div>
        <div v-if="period">
          <dt>Project period</dt>
          <dd>{{ period }}</dd>
        </div>
      </dl>
    </div>
  </header>
</template>

<style scoped src="./WalletProjectHeader.css"></style>

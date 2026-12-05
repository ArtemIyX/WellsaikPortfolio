<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import type { Technology } from '@/domain/content/schema'
import Tag from '@/ui/Tag.vue'
import { formatProjectPeriod, projectStatusLabels } from './project-facts'

const props = defineProps<{
  project: Readonly<ProjectSummary>
  technologies: readonly Technology[]
  categoryLabels: readonly string[]
  returnTo: RouteLocationRaw
  returnWorkspace?: 'career' | 'projects'
  onReturn: (event: MouseEvent) => Promise<void>
}>()

const period = computed(() => formatProjectPeriod(props.project.period))
</script>

<template>
  <header class="project-header">
    <RouterLink v-slot="{ href }" :to="returnTo" custom>
      <a
        class="project-return"
        :class="{ 'project-return-career': returnWorkspace === 'career' }"
        :href="href"
        @click="onReturn"
      >{{ returnWorkspace === 'career' ? 'Back to career' : 'Back to projects' }}</a>
    </RouterLink>

    <div class="project-intro">
      <ul v-if="categoryLabels.length" class="project-categories" aria-label="Project categories">
        <li v-for="(category, index) in categoryLabels" :key="index">{{ category }}</li>
      </ul>
      <h1 class="project-title" tabindex="-1">{{ project.title }}</h1>
      <p class="project-summary">{{ project.summary }}</p>
    </div>

    <dl v-if="technologies.length || project.status || period" class="project-facts">
      <div v-if="technologies.length" class="project-fact">
        <dt>Technologies</dt>
        <dd>
          <ul class="project-tags">
            <li v-for="technology in technologies" :key="technology.id">
              <Tag>{{ technology.label }}</Tag>
            </li>
          </ul>
        </dd>
      </div>
      <div v-if="project.status" class="project-fact">
        <dt>Status</dt>
        <dd>{{ projectStatusLabels[project.status] }}</dd>
      </div>
      <div v-if="period" class="project-fact">
        <dt>Period</dt>
        <dd>{{ period }}</dd>
      </div>
    </dl>
  </header>
</template>

<style scoped src="./ProjectHeader.css"></style>

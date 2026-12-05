<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import type { Studio, Technology } from '@/domain/content/schema'
import type { DocumentReturnLink } from '@/app/navigation'
import Tag from '@/ui/Tag.vue'
import { formatProjectPeriod, projectStatusLabels } from './project-facts'

const props = defineProps<{
  project: Readonly<ProjectSummary>
  technologies: readonly Technology[]
  categoryLabels: readonly string[]
  returnTo: RouteLocationRaw
  returnWorkspace?: DocumentReturnLink['workspace']
  onReturn: (event: MouseEvent) => Promise<void>
  caseStudy?: boolean
  studio?: Pick<Studio, 'name' | 'website'>
}>()

const period = computed(() => formatProjectPeriod(props.project.period))
const returnLabel = computed(() => {
  if (props.returnWorkspace === 'overview') return 'Back to Selected Projects'
  return props.returnWorkspace === 'career' ? 'Back to career' : 'Back to projects'
})
</script>

<template>
  <header class="project-header" :class="{ 'case-study-header': caseStudy }">
    <RouterLink v-if="!caseStudy" v-slot="{ href }" :to="returnTo" custom>
      <a
        class="project-return"
        :class="{ 'project-return-career': returnWorkspace === 'career' }"
        :href="href"
        @click="onReturn"
      >{{ returnLabel }}</a>
    </RouterLink>

    <div class="project-intro">
      <ul v-if="!caseStudy && categoryLabels.length" class="project-categories" aria-label="Project categories">
        <li v-for="(category, index) in categoryLabels" :key="index">{{ category }}</li>
      </ul>
      <h1 class="project-title" tabindex="-1">{{ project.title }}</h1>
      <a
        v-if="caseStudy && studio?.website"
        class="project-studio"
        :href="studio.website"
        target="_blank"
        rel="noopener noreferrer"
      >{{ studio.name }}</a>
      <p v-else-if="caseStudy && studio" class="project-studio">{{ studio.name }}</p>
      <p class="project-summary">{{ project.summary }}</p>
    </div>

    <dl v-if="!caseStudy && (technologies.length || project.status || period)" class="project-facts">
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

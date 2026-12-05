<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { formatCareerPeriod, type CareerRole } from '@/features/career/careerModel'
import type { Studio } from '@/domain/content/schema'
import { routeForProject, routeForStudio } from '@/router/routes'
import { careerProjectFocusKey, disclosureLabel, focusCareerLink, roleHeadingId } from './career-presentation'

const props = defineProps<{ entry: CareerRole; studio: Studio; undated?: boolean }>()
const role = computed(() => props.entry.role)
const headingId = computed(() => roleHeadingId(role.value.id))
const dateNote = computed(() => {
  const { period } = role.value
  const yearStart = period?.start?.precision === 'year'
  const yearEnd = period?.end.kind === 'ended' && period.end.date?.precision === 'year'
  if (yearStart && yearEnd) return 'Year-only dates'
  if (yearStart) return 'Year-only start'
  if (yearEnd) return 'Year-only end'
  return undefined
})
const disclosures = computed(() => [...new Set([props.studio.disclosure, role.value.disclosure])]
  .map(disclosureLabel).filter((label) => label !== undefined))
const projects = computed(() => props.entry.projects.map((project, index) => ({
  project,
  period: formatCareerPeriod(project.period),
  focusKey: careerProjectFocusKey(role.value.id, project.id, index),
})))
</script>

<template>
  <article
    class="career-entry"
    :class="{ 'career-entry-undated': undated, 'career-entry-current': role.period?.end.kind === 'ongoing' }"
    :aria-labelledby="headingId"
  >
    <div v-if="entry.periodLabel" class="career-period">
      <span>{{ entry.periodLabel }}</span>
      <span v-if="dateNote" class="career-date-note">{{ dateNote }}</span>
    </div>

    <div class="career-entry-copy">
      <div class="career-studio">
        <RouterLink
          class="career-link"
          :to="routeForStudio(studio.id)"
          :data-focus-key="'studio-role:' + role.id"
          @click.capture="focusCareerLink"
        >
          {{ studio.name }}
          <span class="career-link-context" aria-hidden="true">Studio profile</span>
        </RouterLink>
        <span v-if="disclosures.length" class="career-disclosure">{{ disclosures.join(' · ') }}</span>
      </div>
      <component :is="undated ? 'h3' : 'h2'" :id="headingId" class="career-role-title">{{ role.title }}</component>

      <p v-if="role.summary" class="career-summary">{{ role.summary }}</p>
      <div v-if="role.responsibilities?.length || role.achievements?.length" class="career-details">
        <p v-for="(responsibility, index) in role.responsibilities" :key="'responsibility:' + index">{{ responsibility }}</p>
        <p v-for="(achievement, index) in role.achievements" :key="'achievement:' + index">{{ achievement }}</p>
      </div>

      <div v-if="projects.length" class="career-related">
        <p class="career-related-label">{{ projects.length === 1 ? 'Related project' : 'Related projects' }}</p>
        <ul class="career-projects">
          <li v-for="{ project, period, focusKey } in projects" :key="project.id">
            <RouterLink
              class="career-link"
              :to="routeForProject(project.id)"
              :data-focus-key="focusKey"
              @click.capture="focusCareerLink"
            >
              {{ project.title }}
              <span class="career-link-context" aria-hidden="true">Project details</span>
            </RouterLink>
            <span v-if="period" class="career-project-period">{{ period }}</span>
          </li>
        </ul>
      </div>
    </div>
  </article>
</template>

<style scoped src="./CareerEntry.css"></style>
<style scoped src="./career-link.css"></style>

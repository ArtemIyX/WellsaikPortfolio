<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { CareerRole } from '@/features/career/careerModel'
import type { Disclosure } from '@/domain/content/schema'
import { formatProjectPeriod } from '@/features/projects/project-facts'
import { routeForProject } from '@/router/routes'
import { careerProjectFocusKey, disclosureLabel, focusCareerLink, roleHeadingId } from './career-presentation'

const props = defineProps<{
  entry: CareerRole
  studioDisclosure: Disclosure
}>()
const role = computed(() => props.entry.role)
const headingId = computed(() => roleHeadingId(role.value.id))
const disclosure = computed(() => role.value.disclosure === props.studioDisclosure
  ? undefined
  : disclosureLabel(role.value.disclosure))
const projects = computed(() => props.entry.projects.map(({ id, title, period }, index) => ({
  id,
  title,
  periodLabel: formatProjectPeriod(period),
  focusKey: careerProjectFocusKey(role.value.id, id, index),
})))
</script>

<template>
  <article class="career-role" :aria-labelledby="headingId">
    <h2
      :id="headingId"
      class="role-title"
      :data-focus-key="'role:' + role.id"
      tabindex="-1"
    >{{ role.title }}</h2>

    <dl v-if="entry.periodLabel || disclosure" class="role-meta">
      <div v-if="entry.periodLabel">
        <dt class="visually-hidden">Period</dt>
        <dd>{{ entry.periodLabel }}</dd>
      </div>
      <div v-if="disclosure">
        <dt class="visually-hidden">Disclosure</dt>
        <dd>{{ disclosure }}</dd>
      </div>
    </dl>

    <p v-if="role.summary" class="role-summary">{{ role.summary }}</p>
    <div v-if="role.responsibilities?.length" class="role-detail">
      <h3>Responsibilities</h3>
      <ul>
        <li v-for="item in role.responsibilities" :key="item">{{ item }}</li>
      </ul>
    </div>
    <div v-if="role.achievements?.length" class="role-detail">
      <h3>Achievements</h3>
      <ul>
        <li v-for="item in role.achievements" :key="item">{{ item }}</li>
      </ul>
    </div>

    <ul v-if="entry.technologies.length" class="role-technologies" aria-label="Technologies">
      <li v-for="technology in entry.technologies" :key="technology.id">{{ technology.label }}</li>
    </ul>

    <ul v-if="projects.length" class="role-projects" aria-label="Related projects">
      <li v-for="project in projects" :key="project.id" class="role-project">
        <RouterLink
          class="career-link"
          :to="routeForProject(project.id)"
          :data-focus-key="project.focusKey"
          @click.capture="focusCareerLink"
        >
          <span>{{ project.title }}</span>
          <span class="career-link-context" aria-hidden="true">Project details</span>
        </RouterLink>
        <span v-if="project.periodLabel" class="role-project-period">{{ project.periodLabel }}</span>
      </li>
    </ul>
  </article>
</template>

<style scoped src="./CareerRoleDetail.css"></style>
<style scoped src="./career-link.css"></style>

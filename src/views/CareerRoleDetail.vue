<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { CareerRole } from '@/features/career/careerModel'
import type { Disclosure } from '@/domain/content/schema'
import { routeForProject } from '@/router/routes'
import Tag from '@/ui/Tag.vue'
import { disclosureLabel, roleHeadingId } from './career-presentation'

const props = defineProps<{
  entry: CareerRole
  headingLevel: 2 | 4
  studioDisclosure: Disclosure
  selected?: boolean
  showTechnologies?: boolean
}>()
const role = computed(() => props.entry.role)
const headingId = computed(() => roleHeadingId(role.value.id))
const disclosure = computed(() => role.value.disclosure === props.studioDisclosure
  ? undefined
  : disclosureLabel(role.value.disclosure))
</script>

<template>
  <article
    class="career-role"
    :class="{ 'role-selected': selected }"
    :aria-labelledby="headingId"
    :aria-current="selected ? 'true' : undefined"
  >
    <component
      :is="'h' + headingLevel"
      :id="headingId"
      class="role-title"
      :data-focus-key="'role:' + role.id"
      tabindex="-1"
    >{{ role.title }}</component>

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
      <component :is="'h' + (headingLevel + 1)">Responsibilities</component>
      <ul>
        <li v-for="item in role.responsibilities" :key="item">{{ item }}</li>
      </ul>
    </div>
    <div v-if="role.achievements?.length" class="role-detail">
      <component :is="'h' + (headingLevel + 1)">Achievements</component>
      <ul>
        <li v-for="item in role.achievements" :key="item">{{ item }}</li>
      </ul>
    </div>

    <ul v-if="showTechnologies && entry.technologies.length" class="role-technologies" aria-label="Technologies">
      <li v-for="technology in entry.technologies" :key="technology.id"><Tag>{{ technology.label }}</Tag></li>
    </ul>

    <ul v-if="entry.projects.length" class="role-projects" aria-label="Related projects">
      <li v-for="project in entry.projects" :key="project.id">
        <RouterLink
          :to="routeForProject(project.id)"
          :data-focus-key="'role-project:' + role.id + ':' + project.id"
        >{{ project.title }}</RouterLink>
      </li>
    </ul>
  </article>
</template>

<style scoped src="./CareerRoleDetail.css"></style>

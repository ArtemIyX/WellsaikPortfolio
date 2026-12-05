<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useNavigation } from '@/app/navigation'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import OverviewFeature from './OverviewFeature.vue'
import { useSelectedProjectsReveal } from './useSelectedProjectsReveal'

defineProps<{ projects: readonly ProjectSummary[] }>()

const section = useTemplateRef<HTMLElement>('section')
const navigation = useNavigation()
const { revealFocusedLink, rememberLink } = useSelectedProjectsReveal(section, navigation)
</script>

<template>
  <div ref="section" class="project-story" @click.capture="rememberLink" @focusin="revealFocusedLink">
    <div class="project-stage">
      <slot />
      <section
        v-if="projects.length"
        class="selected-projects"
        aria-labelledby="selected-projects"
      >
        <h2 id="selected-projects" class="selected-heading">Selected projects</h2>
        <div class="featured-projects">
          <OverviewFeature v-for="project in projects" :key="project.id" :project="project" />
        </div>
      </section>
      <slot name="career" />
      <div class="project-meter" aria-hidden="true"><span></span></div>
    </div>
  </div>
</template>

<style scoped src="./SelectedProjects.css"></style>

<script setup lang="ts">
import type { Project } from '@/domain/content/schema'
import ProjectRepositoryTitle from './ProjectRepositoryTitle.vue'
import TechnicalProjectLayout from './TechnicalProjectLayout.vue'
import './technical-workflows.css'

defineProps<{
  project: Readonly<Project>
  layout: 'loc' | 'cursor'
  label?: string
  intro: string
  facts: readonly string[]
}>()
</script>

<template>
  <TechnicalProjectLayout
    class="technical-workflow"
    :data-workflow="layout"
    :placeholder-color="project.placeholderColor"
  >
    <header class="project-head">
      <div class="project-copy">
        <p v-if="label" class="eyebrow">{{ label }}</p>
        <ProjectRepositoryTitle :project="project" />
        <p class="lede">{{ intro }}</p>
        <ul class="facts" role="list">
          <li v-for="fact in facts" :key="fact">{{ fact }}</li>
        </ul>
      </div>
      <div class="placeholder hero-placeholder" aria-hidden="true" />
    </header>

    <div class="detail">
      <slot />
    </div>

    <footer v-if="$slots.sources" class="sources">
      <h2>Source references</h2>
      <ul role="list">
        <slot name="sources" />
      </ul>
    </footer>
  </TechnicalProjectLayout>
</template>

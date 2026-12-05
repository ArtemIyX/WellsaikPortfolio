<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import ProjectRepositoryTitle from './ProjectRepositoryTitle.vue'
import TechnicalProjectLayout from './TechnicalProjectLayout.vue'

defineProps<
  Pick<CustomPresentationProps, 'project'> & {
    exampleTitle: string
    exampleDescription: string
    workflow: string
    useCase: string
  }
>()
</script>

<template>
  <TechnicalProjectLayout class="compact-plugin" :placeholder-color="project.placeholderColor">
    <header>
      <ProjectRepositoryTitle :project="project" />
      <p class="lede">{{ project.summary }}</p>
      <p v-if="project.tags?.length" class="tags">{{ project.tags.join(' · ') }}</p>
    </header>

    <section class="example" aria-labelledby="plugin-example">
      <header>
        <p class="hint">Example</p>
        <h2 id="plugin-example">{{ exampleTitle }}</h2>
        <p class="example-description">{{ exampleDescription }}</p>
      </header>
      <div class="diagram">
        <slot />
      </div>
    </section>

    <div class="explanation">
      <section>
        <h2>How it works</h2>
        <p>{{ workflow }}</p>
      </section>
      <section>
        <h2>Where it fits</h2>
        <p>{{ useCase }}</p>
      </section>
    </div>
  </TechnicalProjectLayout>
</template>

<style src="./compact-plugin.css"></style>

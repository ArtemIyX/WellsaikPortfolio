<script setup lang="ts">
import { readonly, useTemplateRef, type Component } from 'vue'
import type { Project, Technology } from '@/domain/content/schema'
import ActionButton from '@/ui/ActionButton.vue'
import ErrorState from '@/ui/ErrorState.vue'
import Skeleton from '@/ui/Skeleton.vue'
import { useCustomPresentation } from './useCustomPresentation'

const props = defineProps<{
  presentationKey: string
  title?: string
  project: Readonly<Project>
  technologies: readonly Technology[]
  resolveAsset: (id: string) => string | undefined
  openProject: (id: string) => Promise<void>
  loadPresentation: (key: string) => Promise<Component>
}>()

const { state, retry } = useCustomPresentation(
  () => props.presentationKey,
  () => props.loadPresentation,
)
const region = useTemplateRef<HTMLDivElement>('region')

function retryFromControl() {
  region.value?.focus({ preventScroll: true })
  retry()
}

function reloadPage() {
  window.location.reload()
}
</script>

<template>
  <div ref="region" class="custom-presentation" tabindex="-1">
    <h2 v-if="title">{{ title }}</h2>
    <Skeleton v-if="state.kind === 'pending'" label="Loading project presentation" layout="document" />
    <ErrorState
      v-else-if="state.kind === 'error'"
      title="Project presentation could not load"
      description="Try loading the presentation again."
    >
      <ActionButton @click="retryFromControl">Try again</ActionButton>
      <ActionButton v-if="state.allowReload" variant="quiet" @click="reloadPage">Reload page</ActionButton>
    </ErrorState>
    <component
      :is="state.component"
      v-else
      :project="readonly(project)"
      :technologies="readonly(technologies)"
      :resolve-asset="resolveAsset"
      :open-project="openProject"
    />
  </div>
</template>

<style scoped src="./CustomPresentation.css"></style>

<script setup lang="ts">
import { computed, type Component } from 'vue'
import type { ProjectDocuments } from '@/domain/content/document-types'
import type { AssetRecord, EmploymentRole, Project, Technology } from '@/domain/content/schema'
import ErrorState from '@/ui/ErrorState.vue'
import MediaFigure from '@/ui/MediaFigure.vue'
import TextLink from '@/ui/TextLink.vue'
import ProjectCode from '../media/ProjectCode.vue'
import ProjectDiagram from '../media/ProjectDiagram.vue'
import ProjectGallery from '../media/ProjectGallery.vue'
import ProjectVideo from '../media/ProjectVideo.vue'
import CustomPresentation from './CustomPresentation.vue'
import ProjectContributions from './ProjectContributions.vue'
import ProjectLinks from './ProjectLinks.vue'
import ProjectMarkdown from './ProjectMarkdown.vue'
import ProjectMetrics from './ProjectMetrics.vue'
import type { DocumentSection } from './sections'

const props = defineProps<{
  section: DocumentSection
  project: Readonly<Project>
  documents: ProjectDocuments
  technologies: readonly Technology[]
  roles: readonly EmploymentRole[]
  getAsset: (id: string) => AssetRecord | undefined
  resolveAsset: (id: string) => string | undefined
  openProject: (id: string) => Promise<void>
  loadPresentation: (key: string) => Promise<Component>
}>()

const cover = computed(() => {
  if (props.section.type !== 'cover') return undefined
  const { image } = props.section
  const source = props.resolveAsset(image.assetId)
  const asset = props.getAsset(image.assetId)
  if (!source || asset?.kind !== 'image') return undefined
  return { source, image, width: asset.width, height: asset.height }
})
const document = computed(() =>
  props.section.type === 'markdown' ? props.documents.markdown[props.section.path] : undefined,
)
const code = computed(() =>
  props.section.type === 'code' ? props.documents.snippets[props.section.path] : undefined,
)
const transcript = computed(() => {
  if (props.section.type !== 'video' || !props.section.video.transcript) return undefined
  return props.documents.markdown[props.section.video.transcript]
})
const pdfSource = computed(() => {
  if (props.section.type !== 'pdf') return undefined
  const { assetId } = props.section
  return props.getAsset(assetId)?.kind === 'pdf' ? props.resolveAsset(assetId) : undefined
})
</script>

<template>
  <template v-if="section.type === 'markdown'">
    <ProjectMarkdown v-if="document" :document="document" :title="section.title" />
    <ErrorState v-else title="Document unavailable" />
  </template>
  <ProjectGallery
    v-else-if="section.type === 'gallery'"
    :images="section.images"
    :title="section.title"
  />
  <ProjectVideo v-else-if="section.type === 'video'" :video="section.video">
    <template v-if="transcript" #transcript>
      <ProjectMarkdown :document="transcript" />
    </template>
  </ProjectVideo>
  <ProjectDiagram
    v-else-if="section.type === 'diagram'"
    :image="section.image"
    :title="section.title"
    :description="section.description"
  />
  <template v-else-if="section.type === 'code'">
    <ProjectCode
      v-if="code !== undefined"
      :code="code"
      :language="section.language"
      :title="section.title"
      :description="section.description"
    />
    <ErrorState v-else title="Code sample unavailable" />
  </template>
  <ProjectMetrics
    v-else-if="section.type === 'metrics'"
    :metrics="section.metrics"
    :title="section.title"
  />
  <ProjectContributions
    v-else-if="section.type === 'contributions'"
    :contributions="section.contributions"
    :roles="roles"
    :title="section.title"
  />
  <ProjectLinks
    v-else-if="section.type === 'links'"
    :links="section.links"
    :title="section.title"
  />
  <section v-else-if="section.type === 'pdf' && pdfSource" class="project-pdf">
    <h2 v-if="section.title">{{ section.title }}</h2>
    <TextLink :href="pdfSource" target="_blank" variant="secondary">{{ section.label }}</TextLink>
  </section>
  <CustomPresentation
    v-else-if="section.type === 'custom'"
    :presentation-key="section.key"
    :title="section.title"
    :project="project"
    :technologies="technologies"
    :resolve-asset="resolveAsset"
    :open-project="openProject"
    :load-presentation="loadPresentation"
  />
  <MediaFigure
    v-else-if="section.type === 'cover' && cover"
    :src="cover.source"
    :alt="cover.image.alt"
    :caption="cover.image.caption"
    :width="cover.width"
    :height="cover.height"
  />
  <section v-else-if="section.type === 'roles'" class="project-roles">
    <h2>Associated roles</h2>
    <ul>
      <li v-for="role in section.roles" :key="role.id">{{ role.title }}</li>
    </ul>
  </section>
</template>

<style scoped src="./ProjectBlockView.css"></style>

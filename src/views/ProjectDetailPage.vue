<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useNavigation } from '@/app/navigation'
import { assetRecord, assetUrl } from '@/domain/content/catalog'
import { projectRepository } from '@/domain/content/project-repository'
import { getProjectContext, getProjectSummary } from '@/domain/content/selectors'
import ProjectDocument from '@/features/projects/ProjectDocument.vue'
import ProjectHeader from '@/features/projects/ProjectHeader.vue'
import ActionButton from '@/ui/ActionButton.vue'
import ErrorState from '@/ui/ErrorState.vue'
import Skeleton from '@/ui/Skeleton.vue'
import NotFoundPage from './NotFoundPage.vue'
import { useProjectDetail } from './useProjectDetail'

const route = useRoute()
const navigation = useNavigation()
const project = computed(() =>
  getProjectSummary(
    typeof route.params.projectId === 'string' ? route.params.projectId : undefined,
  ),
)
const projectId = computed(() => project.value?.id)
const context = computed(() => (project.value ? getProjectContext(project.value) : undefined))
const categoryLabels = computed(() => context.value?.categories.map(({ label }) => label) ?? [])
const returnLink = computed(() =>
  navigation.returnLink({ kind: 'project', id: projectId.value ?? '' }),
)
const { state, load } = useProjectDetail(projectId)
const detail = useTemplateRef<HTMLElement>('detail')
const retried = ref(false)

watch(projectId, () => {
  retried.value = false
})
watch(
  [() => route.fullPath, () => state.value.status],
  ([, status]) => {
    if (status === 'ready') navigation.projectRendered(route.path)
  },
  { flush: 'post' },
)

function retry() {
  retried.value = true
  detail.value?.querySelector('h1')?.focus({ preventScroll: true })
  void load()
}

function reload() {
  window.location.reload()
}

function openProject(id: string) {
  return navigation.openDocument({ kind: 'project', id })
}
</script>

<template>
  <article v-if="project && context" ref="detail" class="project-detail">
    <ProjectHeader
      :project="project"
      :technologies="context.technologies"
      :category-labels="categoryLabels"
      :return-to="returnLink.to"
      :return-workspace="returnLink.workspace"
      :on-return="returnLink.onClick"
    />

    <Skeleton
      v-if="state.status === 'loading'"
      layout="document"
      label="Loading project document"
    />
    <ErrorState
      v-else-if="state.status === 'error'"
      title="Project document unavailable"
      description="Try loading this document again."
    >
      <div class="recovery-actions">
        <ActionButton variant="secondary" @click="retry">Retry</ActionButton>
        <ActionButton v-if="retried" variant="quiet" @click="reload">Reload page</ActionButton>
      </div>
    </ErrorState>
    <ProjectDocument
      v-else-if="state.status === 'ready'"
      :key="state.detail.project.id"
      :project="state.detail.project"
      :documents="state.detail.documents"
      :technologies="context.technologies"
      :roles="context.roles"
      :resolve-asset="assetUrl"
      :get-asset="assetRecord"
      :open-project="openProject"
      :load-presentation="projectRepository.loadPresentation"
    />
  </article>
  <NotFoundPage v-else />
</template>

<style scoped src="./ProjectDetailPage.css"></style>

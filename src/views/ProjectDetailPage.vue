<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useNavigation } from '@/app/navigation'
import { assetRecord, assetUrl } from '@/domain/content/catalog'
import { projectRepository } from '@/domain/content/project-repository'
import { getProjectContext, getProjectSummary, getStudioForRole } from '@/domain/content/selectors'
import ProjectDocument from '@/features/projects/ProjectDocument.vue'
import ProjectHeader from '@/features/projects/ProjectHeader.vue'
import WalletProjectHeader from '@/features/projects/WalletProjectHeader.vue'
import WarDefiProjectHeader from '@/content/projects/coffeee-io-multiplayer-shooter/ProjectHeader.vue'
import RiftbornProjectHeader from '@/content/projects/riftborn/ProjectHeader.vue'
import RockBeltProjectHeader from '@/content/projects/rockbelt/ProjectHeader.vue'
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
const studio = computed(() => {
  const role = context.value?.roles[0]
  return role && navigation.caseStudyLayout ? getStudioForRole(role.id) : undefined
})
const returnLink = computed(() =>
  navigation.returnLink({ kind: 'project', id: projectId.value ?? '' }),
)
const { state, load } = useProjectDetail(projectId)
const detail = useTemplateRef<HTMLElement>('detail')
const temporaryHeading = useTemplateRef<HTMLHeadingElement>('temporaryHeading')
const retried = ref(false)

watch(projectId, () => {
  retried.value = false
})
watch(
  [() => route.fullPath, () => state.value.status],
  async ([, status], _previous, onCleanup) => {
    if (status !== 'ready') return
    const focusedHeading = temporaryHeading.value
    const shouldTransferFocus = focusedHeading !== null && focusedHeading === document.activeElement
    let cancelled = false
    onCleanup(() => { cancelled = true })
    await nextTick()
    if (cancelled) return

    if (shouldTransferFocus && document.activeElement === document.body) {
      const heading = detail.value?.querySelector('h1')
      if (heading) {
        if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
        heading.focus({ preventScroll: true })
      }
    }
    navigation.projectRendered(route.path)
  },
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
  <article
    v-if="project && context"
    ref="detail"
    class="project-detail"
    :class="{ 'project-case-study': navigation.caseStudyLayout }"
  >
    <WalletProjectHeader
      v-if="project.id === 'swiss-tech-capital-mobile-app'"
      :project="project"
      :role="context.roles[0]"
      :studio="studio"
    />
    <WarDefiProjectHeader
      v-else-if="project.id === 'coffeee-io-multiplayer-shooter'"
      :project="project"
      :role="context.roles[0]"
      :studio="studio"
    />
    <RiftbornProjectHeader v-else-if="project.id === 'riftborn'" :project="project" />
    <RockBeltProjectHeader v-else-if="project.id === 'rockbelt'" :project="project" />
    <ProjectHeader
      v-else-if="project.detailLayout !== 'technical'"
      :project="project"
      :technologies="context.technologies"
      :category-labels="categoryLabels"
      :case-study="navigation.caseStudyLayout"
      :studio="studio"
      :return-to="returnLink.to"
      :return-workspace="returnLink.workspace"
      :on-return="returnLink.onClick"
    />

    <h1 v-else-if="state.status !== 'ready'" ref="temporaryHeading" tabindex="-1">{{ project.title }}</h1>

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
    <component
      :is="state.detail.presentation"
      v-else-if="state.status === 'ready' && state.detail.presentation"
      :key="state.detail.project.id"
      :project="state.detail.project"
      :technologies="context.technologies"
      :resolve-asset="assetUrl"
      :open-project="openProject"
    />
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

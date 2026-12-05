<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { assetUrl } from '@/domain/content/catalog'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import { focusProjectLink } from '@/features/projects/focusProjectLink'
import { projectTileKind } from '@/features/projects/projectTileKind'
import { useProjectCardMotion } from '@/features/projects/useProjectCardMotion'
import { routeForProject } from '@/router/routes'
import { resolveProjectPreview } from './project-preview'

const props = defineProps<{ project: ProjectSummary }>()
const imageUrl = computed(() => {
  const cover = assetUrl(props.project.catalogCovers?.grid)
  if (cover) return cover
  const preview = resolveProjectPreview(props.project)
  const previewUrl = preview?.kind === 'image' ? preview.source : assetUrl(preview?.video.poster)
  return previewUrl ?? assetUrl(props.project.catalogCovers?.list)
})

const { startIdle, leave, press, endPress, activate } = useProjectCardMotion()
</script>

<template>
  <article
    ref="card"
    class="project-tile"
    :data-large-title="(project.gridImportance ?? 1) >= 3 ? '' : undefined"
    :data-orientation="project.gridOrientation"
    :data-project-kind="projectTileKind[project.kind]"
    :data-thumbnail="imageUrl ? '' : undefined"
    @pointerenter="startIdle"
    @pointerleave="leave"
    @pointerdown="press"
    @pointerup="endPress"
    @pointercancel="leave"
  >
    <RouterLink v-slot="{ href, navigate }" :to="routeForProject(project.id)" custom>
      <a
        class="tile-link"
        :href="href"
        :data-focus-key="'project:' + project.id"
        @click.capture="focusProjectLink"
        @click="activate($event, navigate)"
      >
        <div ref="face" class="tile-face">
          <span class="art-motion">
            <span ref="art" class="art-idle">
              <img
                v-if="imageUrl"
                class="tile-art"
                :src="imageUrl"
                alt=""
                loading="lazy"
                decoding="async"
                fetchpriority="low"
              />
              <span
                v-else-if="project.placeholderColor"
                class="tile-art tile-placeholder"
                :style="{ backgroundColor: project.placeholderColor }"
                aria-hidden="true"
              />
            </span>
          </span>
          <div class="tile-content">
            <h3 class="title-motion">
              <span ref="title" class="title-idle">{{ project.title }}</span>
            </h3>
          </div>
        </div>
      </a>
    </RouterLink>
  </article>
</template>

<style scoped src="./ProjectTile.css"></style>

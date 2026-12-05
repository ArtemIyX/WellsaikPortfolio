<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { assetUrl } from '@/domain/content/catalog'
import type { ProjectSummary } from '@/domain/content/catalog-types'
import { getProjectContext } from '@/domain/content/selectors'
import { focusProjectLink } from '@/features/projects/focusProjectLink'
import { projectKindLabels } from '@/features/projects/project-facts'
import { projectTileKind } from '@/features/projects/projectTileKind'
import { useProjectCardMotion } from '@/features/projects/useProjectCardMotion'
import { routeForProject } from '@/router/routes'

const props = defineProps<{ project: ProjectSummary }>()
const technologies = computed(() => getProjectContext(props.project).technologies)
const coverUrl = computed(() => assetUrl(props.project.catalogCovers?.list))
const { startIdle, leave, press, endPress, activate } = useProjectCardMotion()
</script>

<template>
  <article
    ref="card"
    class="row"
    :data-project-kind="projectTileKind[project.kind]"
    @pointerenter="startIdle"
    @pointerleave="leave"
    @pointerdown="press"
    @pointerup="endPress"
    @pointercancel="leave"
  >
    <div ref="face" class="row-face" :class="{ 'has-cover': coverUrl || project.placeholderColor }">
      <div class="details">
        <h3>
          <RouterLink v-slot="{ href, navigate }" :to="routeForProject(project.id)" custom>
            <a
              class="row-link"
              :href="href"
              :data-focus-key="'project:' + project.id"
              @click.capture="focusProjectLink"
              @click="activate($event, navigate)"
            >
              <span class="title-motion">
                <span ref="title" class="title-idle">{{ project.title }}</span>
              </span>
            </a>
          </RouterLink>
        </h3>
        <div class="copy-motion">
          <p>{{ project.summary }}</p>
          <div class="row-meta">
            <span class="project-kind">{{ projectKindLabels[project.kind] }}</span>
            <ul v-if="technologies.length" class="technologies" role="list" aria-label="Technologies">
              <li v-for="technology in technologies" :key="technology.id">{{ technology.label }}</li>
            </ul>
          </div>
        </div>
      </div>

      <div v-if="coverUrl || project.placeholderColor" class="row-preview" aria-hidden="true">
        <div class="art-motion">
          <div ref="art" class="art-idle">
            <img
              v-if="coverUrl"
              class="row-cover"
              :src="coverUrl"
              alt=""
              width="720"
              height="360"
              loading="lazy"
              decoding="async"
              fetchpriority="low"
            >
            <div v-else class="row-cover" :style="{ backgroundColor: project.placeholderColor }" />
          </div>
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped src="./ProjectRow.css"></style>

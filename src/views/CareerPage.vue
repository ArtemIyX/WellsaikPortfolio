<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import { useNavigation } from '@/app/navigation'
import { catalog } from '@/domain/content/catalog'
import { buildCareerModel } from '@/features/career/careerModel'
import CareerTimeline from '@/features/career/CareerTimeline.vue'
import { monthIndexFromDate } from '@/features/career/timelineMath'
import { routeForStudio } from '@/router/routes'
import CareerRoleDetail from './CareerRoleDetail.vue'
import StudioLogo from './StudioLogo.vue'
import WorkspacePage from './WorkspacePage.vue'
import { disclosureLabel, roleHeadingId } from './career-presentation'

const navigation = useNavigation()
const model = buildCareerModel(catalog, monthIndexFromDate(new Date()))
const studioList = useTemplateRef<HTMLElement>('studio-list')
const selectedRoleId = computed(() => navigation.viewState.selectedRoleId)

function selectRole(roleId: string) {
  const roleHeading = document.getElementById(roleHeadingId(roleId))
  if (!roleHeading || !studioList.value?.contains(roleHeading)) return

  navigation.setViewState({ ...navigation.viewState, selectedRoleId: roleId })
  roleHeading.focus({ preventScroll: true })
  roleHeading.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
}

function updateViewport(timeline: { zoom: number; scrollLeft: number }) {
  const current = navigation.viewState.timeline
  if (current?.zoom === timeline.zoom && current.scrollLeft === timeline.scrollLeft) return
  navigation.setViewState({ ...navigation.viewState, timeline })
}
</script>

<template>
  <WorkspacePage title="Career" class="career-page">
    <div v-if="model.studios.length" class="career-content">
      <CareerTimeline
        v-if="model.timeline"
        :model="model.timeline"
        :selected-role-id="selectedRoleId"
        :viewport="navigation.viewState.timeline"
        @select-role="selectRole"
        @viewport-change="updateViewport"
      />

      <section ref="studio-list" class="studios" aria-labelledby="studios-heading">
        <h2 id="studios-heading">Studios</h2>

        <article v-for="entry in model.studios" :key="entry.studio.id" class="studio-row">
          <header class="studio-header">
            <StudioLogo v-if="entry.studio.logo" :image="entry.studio.logo" />
            <div class="studio-identity">
              <h3>{{ entry.studio.name }}</h3>
              <p v-if="disclosureLabel(entry.studio.disclosure)" class="studio-disclosure">
                {{ disclosureLabel(entry.studio.disclosure) }}
              </p>
              <p v-if="entry.studio.description" class="studio-description">{{ entry.studio.description }}</p>
            </div>
            <RouterLink
              class="studio-link"
              :to="routeForStudio(entry.studio.id)"
              :aria-label="'View studio: ' + entry.studio.name"
              :data-focus-key="'studio:' + entry.studio.id"
            >View studio</RouterLink>
          </header>

          <ul v-if="entry.roles.length" class="studio-roles" :aria-label="'Roles at ' + entry.studio.name">
            <li v-for="role in entry.roles" :key="role.role.id">
              <CareerRoleDetail
                :entry="role"
                :heading-level="4"
                :studio-disclosure="entry.studio.disclosure"
                :selected="selectedRoleId === role.role.id"
              />
            </li>
          </ul>
        </article>
      </section>
    </div>
    <p v-else class="career-empty">No studios are listed.</p>
  </WorkspacePage>
</template>

<style scoped src="./CareerPage.css"></style>

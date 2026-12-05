<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { catalog } from '@/domain/content/catalog'
import { routeForWorkspace } from '@/router/routes'
import TextLink from '@/ui/TextLink.vue'
import { curriculumVitaeUrl } from './directory-content'
import { resolveOverviewContent } from './overview-content'
import SelectedProjects from './SelectedProjects.vue'

const { profile, contacts } = catalog
const { selectedProjects, employment, milestones } = resolveOverviewContent(catalog)
const cvUrl = curriculumVitaeUrl(contacts.cv)
</script>

<template>
  <div class="overview">
    <SelectedProjects :projects="selectedProjects">
      <section class="hero" aria-labelledby="profile-name">
        <div class="identity">
          <h1 id="profile-name" tabindex="-1">{{ profile.name }}</h1>
          <p class="role">{{ profile.title }}</p>
          <p class="biography">{{ profile.biography }}</p>
          <ul v-if="profile.specialization || profile.location" class="profile-details" aria-label="Profile details">
            <li v-if="profile.specialization">{{ profile.specialization }}</li>
            <li v-if="profile.location">{{ profile.location }}</li>
          </ul>
          <div class="actions" data-opening-end>
            <TextLink :to="routeForWorkspace('projects')" variant="primary">View projects</TextLink>
            <TextLink :to="routeForWorkspace('career')" variant="secondary">View career</TextLink>
            <TextLink v-if="cvUrl" :href="cvUrl" variant="quiet" target="_blank">Open CV</TextLink>
          </div>
        </div>
      </section>
      <template #career>
        <section class="overview-career" aria-labelledby="overview-career-title">
          <h2 id="overview-career-title">
            <RouterLink
              class="overview-career-link"
              :to="routeForWorkspace('career')"
              data-focus-key="overview-career"
            >
              <span class="overview-career-link-text">Career history</span>
            </RouterLink>
          </h2>
          <p v-if="employment" class="overview-current-role">{{ employment.role.title }} · {{ employment.studio.name }}</p>
          <ol
            v-if="milestones.length"
            class="overview-career-timeline"
            aria-label="Career timeline"
            role="list"
            :style="{ '--milestone-count': milestones.length }"
          >
            <li
              v-for="(milestone, index) in milestones"
              :key="milestone.id"
              class="overview-career-milestone"
              :class="{ 'is-ongoing': milestone.ongoing }"
              :style="{ '--milestone-index': index }"
            >
              <span class="overview-career-rail" aria-hidden="true"></span>
              <span class="overview-career-dates">
                <strong>{{ milestone.studio }}</strong>
                <span>{{ milestone.years }}</span>
              </span>
            </li>
          </ol>
        </section>
      </template>
    </SelectedProjects>
  </div>
</template>

<style scoped src="./OverviewPage.css"></style>

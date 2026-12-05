<script setup lang="ts">
import { catalog } from '@/domain/content/catalog'
import { routeForProject, routeForStudio, routeForWorkspace } from '@/router/routes'
import TextLink from '@/ui/TextLink.vue'
import { curriculumVitaeUrl } from './directory-content'
import { resolveOverviewContent } from './overview-content'
import ProjectRow from './ProjectRow.vue'

const { profile, contacts } = catalog
const { selectedProjects, highlights } = resolveOverviewContent(catalog)
const cvUrl = curriculumVitaeUrl(contacts.cv)
</script>

<template>
  <div class="overview">
    <section class="hero" aria-labelledby="profile-name">
      <div class="identity">
        <h1 id="profile-name" tabindex="-1">{{ profile.name }}</h1>
        <p class="role">{{ profile.title }}</p>
        <p class="biography">{{ profile.biography }}</p>
        <ul v-if="profile.specialization || profile.location" class="profile-details" aria-label="Profile details">
          <li v-if="profile.specialization">{{ profile.specialization }}</li>
          <li v-if="profile.location">{{ profile.location }}</li>
        </ul>
        <div class="actions">
          <TextLink :to="routeForWorkspace('projects')" variant="primary">View projects</TextLink>
          <TextLink :to="routeForWorkspace('career')" variant="secondary">View career</TextLink>
          <TextLink v-if="cvUrl" :href="cvUrl" variant="quiet" target="_blank">Open CV</TextLink>
        </div>
      </div>
    </section>

    <div v-if="highlights.length || selectedProjects.length" class="portfolio-sections">
      <section v-if="selectedProjects.length" class="selection" aria-labelledby="selected-projects">
        <h2 id="selected-projects">Selected projects</h2>
        <ProjectRow v-for="project in selectedProjects" :key="project.id" :project="project" />
      </section>

      <section v-if="highlights.length" class="selection" aria-labelledby="career-highlights">
        <h2 id="career-highlights">Career highlights</h2>
        <ul class="highlights">
          <li v-for="(highlight, index) in highlights" :key="index" class="highlight">
            <div class="highlight-copy">
              <h3>{{ highlight.label }}</h3>
              <p>{{ highlight.detail }}</p>
            </div>
            <div v-if="highlight.projectId || highlight.studioId" class="highlight-links">
              <TextLink
                v-if="highlight.projectId"
                :to="routeForProject(highlight.projectId)"
                :aria-label="'View project for ' + highlight.label"
              >
                View project
              </TextLink>
              <TextLink
                v-if="highlight.studioId"
                :to="routeForStudio(highlight.studioId)"
                :aria-label="'View studio for ' + highlight.label"
              >
                View studio
              </TextLink>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped src="./OverviewPage.css"></style>

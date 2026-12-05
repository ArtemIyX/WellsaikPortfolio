<script setup lang="ts">
import { catalog } from '@/domain/content/catalog'
import { routeForProject, routeForStudio, routeForWorkspace } from '@/router/routes'
import TextLink from '@/ui/TextLink.vue'
import ProjectRow from './ProjectRow.vue'

const { profile } = catalog
const selectedProjects = profile.featuredProjectIds.flatMap((id) => {
  const project = catalog.projects.find((item) => item.id === id)
  return project ? [project] : []
})
const highlights = (profile.highlights ?? []).map((highlight) => ({
  ...highlight,
  studioId: catalog.roles.find((role) => role.id === highlight.roleId)?.studioId,
}))
</script>

<template>
  <div class="overview">
    <section class="hero" aria-labelledby="profile-name">
      <div class="identity">
        <h1 id="profile-name" tabindex="-1">{{ profile.name }}</h1>
        <p class="role">{{ profile.title }}</p>
        <p class="biography">{{ profile.biography }}</p>
        <p v-if="profile.specialization" class="specialization">{{ profile.specialization }}</p>
        <div class="actions">
          <TextLink :to="routeForWorkspace('projects')" variant="primary">View projects</TextLink>
          <TextLink :to="routeForWorkspace('career')" variant="secondary">View career</TextLink>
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
          <li v-for="highlight in highlights" :key="highlight.label + highlight.detail" class="highlight">
            <h3>{{ highlight.label }}</h3>
            <p>{{ highlight.detail }}</p>
            <div v-if="highlight.projectId || highlight.studioId" class="highlight-links">
              <TextLink v-if="highlight.projectId" :to="routeForProject(highlight.projectId)">View project</TextLink>
              <TextLink v-if="highlight.studioId" :to="routeForStudio(highlight.studioId)">View studio</TextLink>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped src="./OverviewPage.css"></style>

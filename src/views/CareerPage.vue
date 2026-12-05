<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { catalog } from '@/domain/content/catalog'
import { routeForStudio } from '@/router/routes'
import { formatPeriod } from './formatPeriod'
import WorkspacePage from './WorkspacePage.vue'

const studios = catalog.studios.map((studio) => ({
  ...studio,
  roles: catalog.roles.filter(({ studioId }) => studioId === studio.id),
}))
</script>

<template>
  <WorkspacePage title="Career">
    <div v-if="studios.length" class="workspace-content">
      <article v-for="studio in studios" :key="studio.id" class="directory-row">
        <h2>
          <RouterLink :to="routeForStudio(studio.id)" :data-focus-key="'studio:' + studio.id">{{ studio.name }}</RouterLink>
        </h2>
        <p v-if="studio.description">{{ studio.description }}</p>
        <ul v-if="studio.roles.length" class="roles">
          <li v-for="role in studio.roles" :key="role.id">
            {{ role.title }}
            <span v-if="formatPeriod(role.period)" class="period">{{ formatPeriod(role.period) }}</span>
          </li>
        </ul>
      </article>
    </div>
  </WorkspacePage>
</template>

<style scoped src="./DirectoryPage.css"></style>

<script setup lang="ts">
import { catalog } from '@/domain/content/catalog'
import WorkspacePage from './WorkspacePage.vue'

const { links } = catalog
const groups = links.groups
  .filter((group) => group.links.length > 0)
  .sort((first, second) => first.order - second.order)
</script>

<template>
  <WorkspacePage title="Links" :description="links.intro">
    <div v-if="groups.length" class="workspace-content">
      <section v-for="group in groups" :key="group.id" class="directory-row">
        <h2>{{ group.title }}</h2>
        <ul class="directory-links">
          <li v-for="link in group.links" :key="link.url + link.label">
            <a :href="link.url">{{ link.label }}</a>
            <p v-if="link.description">{{ link.description }}</p>
          </li>
        </ul>
      </section>
    </div>
    <p v-else class="directory-empty">No links are listed.</p>
  </WorkspacePage>
</template>

<style scoped src="./DirectoryPage.css"></style>

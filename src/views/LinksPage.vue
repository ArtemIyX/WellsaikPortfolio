<script setup lang="ts">
import { catalog } from '@/domain/content/catalog'
import WorkspacePage from './WorkspacePage.vue'

const { links } = catalog
</script>

<template>
  <WorkspacePage title="Links" :description="links.intro">
    <div v-if="links.groups.length" class="workspace-content">
      <section v-for="group in links.groups" :key="group.id" class="directory-row">
        <h2>{{ group.title }}</h2>
        <ul class="directory-links">
          <li v-for="link in group.links" :key="link.url + link.label">
            <a :href="link.url">{{ link.label }}</a>
            <p v-if="link.description">{{ link.description }}</p>
          </li>
        </ul>
      </section>
    </div>
  </WorkspacePage>
</template>

<style scoped src="./DirectoryPage.css"></style>

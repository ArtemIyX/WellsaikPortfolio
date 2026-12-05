<script setup lang="ts">
import { catalog } from '@/domain/content/catalog'
import { linksPageTitle } from '@/router/routes'
import { directoryIcon } from './directory-content'

const { links } = catalog
let index = 0
const groups = links.groups
  .filter((group) => group.links.length > 0)
  .sort((first, second) => first.order - second.order)
  .map((group) => ({
    ...group,
    rows: group.links.map((link) => ({ ...link, icon: directoryIcon(link.url), index: index++ })),
  }))
</script>

<template>
  <div class="links-page">
    <div class="links-content">
      <header class="links-heading">
        <h1 tabindex="-1">{{ linksPageTitle }}</h1>
        <p v-if="links.intro">{{ links.intro }}</p>
      </header>

      <div v-if="groups.length" class="link-groups">
        <div v-for="group in groups" :key="group.id" class="link-group">
          <h2 v-if="groups.length > 1" :id="'links-group-' + group.id">{{ group.title }}</h2>
          <ul
            class="link-stack"
            role="list"
            :aria-labelledby="groups.length > 1 ? 'links-group-' + group.id : undefined"
          >
            <li v-for="link in group.rows" :key="link.url + link.label" :style="{ '--link-index': link.index }">
              <a class="platform-link" :href="link.url">
                <span class="platform-mark" :data-platform="link.icon" aria-hidden="true"></span>
                <span class="platform-copy">
                  <span>{{ link.label }}</span>
                  <span v-if="link.description" class="platform-description">{{ link.description }}</span>
                </span>
              </a>
            </li>
          </ul>
        </div>
      </div>
      <p v-else class="links-empty">No links are listed.</p>
    </div>
  </div>
</template>

<style scoped src="./LinksPage.css"></style>
<style scoped src="./directory-marks.css"></style>

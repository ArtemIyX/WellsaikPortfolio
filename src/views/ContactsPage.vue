<script setup lang="ts">
import { assetUrl, catalog } from '@/domain/content/catalog'
import WorkspacePage from './WorkspacePage.vue'

const { contacts, profile } = catalog
const cvUrl = contacts.cv && assetUrl(contacts.cv.assetId)
const location = [profile.location, profile.timezone].filter(Boolean).join(' · ')
</script>

<template>
  <WorkspacePage title="Contacts" :description="contacts.intro">
    <div class="workspace-content">
      <div v-if="contacts.email || contacts.professionalLinks?.length" class="directory-row">
        <h2>Professional inquiries</h2>
        <a v-if="contacts.email" :href="'mailto:' + contacts.email">{{ contacts.email }}</a>
        <ul v-if="contacts.professionalLinks?.length" class="directory-links">
          <li v-for="link in contacts.professionalLinks" :key="link.url + link.label">
            <a :href="link.url">{{ link.label }}</a>
            <p v-if="link.description">{{ link.description }}</p>
          </li>
        </ul>
      </div>
      <div v-if="contacts.availability || location" class="directory-row">
        <h2 v-if="contacts.availability">{{ contacts.availability.label }}</h2>
        <p v-if="contacts.availability?.detail">{{ contacts.availability.detail }}</p>
        <p v-if="location">{{ location }}</p>
      </div>
      <div v-if="cvUrl" class="directory-row">
        <h2>CV</h2>
        <a :href="cvUrl">Open CV</a>
        <a :href="cvUrl" download>Download CV</a>
      </div>
    </div>
  </WorkspacePage>
</template>

<style scoped src="./DirectoryPage.css"></style>

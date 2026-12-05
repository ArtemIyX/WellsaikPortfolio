<script setup lang="ts">
import { catalog } from '@/domain/content/catalog'
import UiIcon from '@/ui/UiIcon.vue'
import ContactTile from './ContactTile.vue'
import { curriculumVitaeUrl, directoryDate, directoryIcon, emailLink } from './directory-content'

const { contacts, profile } = catalog
const { cv, email, professionalLinks = [], availability } = contacts
const cvUrl = curriculumVitaeUrl(cv)
const location = [profile.location, profile.timezone].filter(Boolean).join(' · ')
const hasActions = Boolean(email || professionalLinks.length || cvUrl)
const firstProfileStep = email ? 3 : 2
</script>

<template>
  <div class="contacts-page">
    <div class="contacts-content">
      <header class="contacts-identity">
        <h1 class="contact-entrance" tabindex="-1" style="--contact-step: 0">{{ profile.name }}</h1>
        <p class="contact-entrance" style="--contact-step: 1">{{ profile.title }}</p>
      </header>

      <div v-if="hasActions" class="contacts-panel">
        <div v-if="email" class="contact-entrance" style="--contact-step: 2">
          <ContactTile class="contact-email" :href="emailLink(email)">
            <span class="contact-mark" aria-hidden="true"><UiIcon name="mail" /></span>
            <span class="contact-copy">
              <span class="contact-email-label">Email</span>
              <strong class="contact-address">{{ email }}</strong>
            </span>
          </ContactTile>
        </div>

        <ul v-if="professionalLinks.length" class="contact-profiles" role="list">
          <li
            v-for="(link, index) in professionalLinks"
            :key="link.url + link.label"
            class="contact-entrance"
            :style="{ '--contact-step': firstProfileStep + index }"
          >
            <ContactTile :href="link.url">
              <span class="contact-mark platform-mark" :data-platform="directoryIcon(link.url)" aria-hidden="true"></span>
              <span class="contact-copy">
                <span>{{ link.label }}</span>
                <span v-if="link.description" class="contact-note">{{ link.description }}</span>
              </span>
            </ContactTile>
          </li>
        </ul>

        <div
          v-if="cv && cvUrl"
          class="contact-entrance"
          :style="{ '--contact-step': firstProfileStep + professionalLinks.length }"
        >
          <ContactTile :href="cvUrl" :title="cv.label" target="_blank" rel="noopener noreferrer">
            <span class="contact-mark" aria-hidden="true"><UiIcon name="file" /></span>
            <span>Open CV</span>
            <span class="contact-format">PDF</span>
          </ContactTile>
        </div>
      </div>
      <p v-else class="contacts-details">No professional contact channels are listed.</p>

      <div v-if="contacts.intro || availability || location || (cvUrl && cv?.updatedOn)" class="contacts-details">
        <p v-if="contacts.intro">{{ contacts.intro }}</p>
        <p v-if="availability"><strong>{{ availability.label }}</strong></p>
        <p v-if="availability?.detail">{{ availability.detail }}</p>
        <p v-if="availability?.updatedOn">
          Updated <time :datetime="availability.updatedOn">{{ directoryDate(availability.updatedOn) }}</time>
        </p>
        <p v-if="location">{{ location }}</p>
        <p v-if="cvUrl && cv?.updatedOn">
          CV updated <time :datetime="cv.updatedOn">{{ directoryDate(cv.updatedOn) }}</time>
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped src="./ContactsPage.css"></style>
<style scoped src="./directory-marks.css"></style>

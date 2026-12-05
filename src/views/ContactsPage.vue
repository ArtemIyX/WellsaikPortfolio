<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef } from 'vue'
import { catalog } from '@/domain/content/catalog'
import { copyText } from '@/lib/clipboard'
import ActionButton from '@/ui/ActionButton.vue'
import TextLink from '@/ui/TextLink.vue'
import WorkspacePage from './WorkspacePage.vue'
import { curriculumVitaeUrl, directoryDate, emailLink } from './directory-content'

const { contacts, profile } = catalog
const { cv, email, professionalLinks, availability } = contacts
const cvUrl = curriculumVitaeUrl(cv)
const location = [profile.location, profile.timezone].filter(Boolean).join(' · ')
const hasChannels = Boolean(email || professionalLinks?.length)
const hasDetails = Boolean(availability || location)
const emailAnchor = useTemplateRef<HTMLAnchorElement>('email-anchor')
const copying = ref(false)
const feedback = ref('')
let active = true

onBeforeUnmount(() => { active = false })

async function copyEmail() {
  if (!email || copying.value) return

  copying.value = true
  feedback.value = ''
  const copied = await copyText(email)
  if (!active) return

  copying.value = false
  if (copied) {
    feedback.value = 'Email copied.'
    return
  }

  const selection = document.getSelection()
  if (selection && emailAnchor.value) {
    const range = document.createRange()
    range.selectNodeContents(emailAnchor.value)
    selection.removeAllRanges()
    selection.addRange(range)
    feedback.value = 'Clipboard access unavailable. Copy the selected address manually.'
  } else {
    feedback.value = 'Clipboard access unavailable. Select and copy the address manually.'
  }
}
</script>

<template>
  <WorkspacePage title="Contacts" :description="contacts.intro">
    <div v-if="hasChannels || hasDetails || cvUrl" class="workspace-content">
      <section v-if="hasChannels" class="directory-row">
        <h2>Professional inquiries</h2>
        <div v-if="email" class="email-contact">
          <div class="contact-actions">
            <a ref="email-anchor" :href="emailLink(email)">{{ email }}</a>
            <ActionButton variant="secondary" :busy="copying" @click="copyEmail">
              Copy email
            </ActionButton>
          </div>
          <p class="copy-feedback" role="status">{{ feedback }}</p>
        </div>
        <ul v-if="professionalLinks?.length" class="directory-links">
          <li v-for="link in professionalLinks" :key="link.url + link.label">
            <a :href="link.url">{{ link.label }}</a>
            <p v-if="link.description">{{ link.description }}</p>
          </li>
        </ul>
      </section>

      <section v-if="hasDetails" class="directory-row">
        <h2>{{ availability?.label ?? 'Location' }}</h2>
        <p v-if="availability?.detail">{{ availability.detail }}</p>
        <p v-if="availability?.updatedOn" class="directory-date">
          Updated <time :datetime="availability.updatedOn">{{ directoryDate(availability.updatedOn) }}</time>
        </p>
        <p v-if="location">{{ location }}</p>
      </section>

      <section v-if="cv && cvUrl" class="directory-row">
        <h2>{{ cv.label }}</h2>
        <p v-if="cv.updatedOn" class="directory-date">
          Updated <time :datetime="cv.updatedOn">{{ directoryDate(cv.updatedOn) }}</time>
        </p>
        <div class="contact-actions">
          <TextLink :href="cvUrl" variant="secondary" target="_blank" rel="noopener noreferrer">Open CV</TextLink>
          <TextLink :href="cvUrl" variant="quiet" download>Download CV</TextLink>
        </div>
      </section>
    </div>
    <p v-else class="directory-empty">No professional contact channels are listed.</p>
  </WorkspacePage>
</template>

<style scoped src="./DirectoryPage.css"></style>

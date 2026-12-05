<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import { catalog } from '@/domain/content/catalog'
import { buildCareerEntries } from '@/features/career/careerModel'
import { routeForStudio } from '@/router/routes'
import { useEntryReveal } from '@/ui/useEntryReveal'
import CareerEntry from './CareerEntry.vue'
import WorkspacePage from './WorkspacePage.vue'
import WorkTitle from './WorkTitle.vue'
import { disclosureLabel, focusCareerLink } from './career-presentation'

defineProps<{ previousTitle?: string }>()

const { datedRoles, undatedRoles, studiosWithoutRoles } = buildCareerEntries(catalog)
const careerContent = useTemplateRef<HTMLElement>('careerContent')
const { revealFocusedEntry } = useEntryReveal(careerContent)
</script>

<template>
  <WorkspacePage title="Career" description="Roles and related projects" class="career-page">
    <template #title>
      <WorkTitle title="Career" :previous-title="previousTitle" />
    </template>
    <div ref="careerContent" @focusin="revealFocusedEntry">
      <ol v-if="datedRoles.length" class="career-timeline" aria-label="Dated roles">
        <li v-for="{ entry, studio } in datedRoles" :key="entry.role.id" data-entry-reveal>
          <CareerEntry :entry="entry" :studio="studio" />
        </li>
      </ol>

      <section v-if="undatedRoles.length" class="career-section" aria-labelledby="undated-heading">
        <h2 id="undated-heading" data-entry-reveal>Undated work</h2>
        <ul class="career-standalone">
          <li v-for="{ entry, studio } in undatedRoles" :key="entry.role.id" data-entry-reveal>
            <CareerEntry :entry="entry" :studio="studio" undated />
          </li>
        </ul>
      </section>

      <section v-if="studiosWithoutRoles.length" class="career-section" aria-labelledby="studios-heading">
        <h2 id="studios-heading" data-entry-reveal>Studios</h2>
        <ul class="career-standalone">
          <li v-for="studio in studiosWithoutRoles" :key="studio.id" data-entry-reveal>
            <h3>
              <RouterLink
                class="career-link"
                :to="routeForStudio(studio.id)"
                :data-focus-key="'studio:' + studio.id"
                @click.capture="focusCareerLink"
              >{{ studio.name }} <span class="career-link-context" aria-hidden="true">Studio profile</span></RouterLink>
            </h3>
            <p v-if="studio.description">{{ studio.description }}</p>
            <p v-if="disclosureLabel(studio.disclosure)" class="career-disclosure">
              {{ disclosureLabel(studio.disclosure) }}
            </p>
          </li>
        </ul>
      </section>

      <p v-if="!datedRoles.length && !undatedRoles.length && !studiosWithoutRoles.length" class="career-disclosure">
        No career entries are listed.
      </p>
    </div>
  </WorkspacePage>
</template>

<style scoped src="./CareerPage.css"></style>
<style scoped src="../ui/entry-reveal.css"></style>
<style scoped src="./career-link.css"></style>

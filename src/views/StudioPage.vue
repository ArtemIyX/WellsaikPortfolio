<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useNavigation } from '@/app/navigation'
import { catalog } from '@/domain/content/catalog'
import { buildCareerStudios, chronologicalRoles } from '@/features/career/careerModel'
import CareerRoleDetail from './CareerRoleDetail.vue'
import StudioLogo from './StudioLogo.vue'
import WorkspacePage from './WorkspacePage.vue'
import { disclosureLabel } from './career-presentation'

const route = useRoute()
const navigation = useNavigation()
const studios = buildCareerStudios(catalog)
const entry = computed(() => studios.find(({ studio }) => studio.id === route.params.studioId))
const studio = computed(() => entry.value?.studio)
const roles = computed(() => entry.value ? chronologicalRoles(entry.value.roles) : [])
const returnLink = computed(() => navigation.returnLink({ kind: 'studio', id: studio.value?.id ?? '' }))
</script>

<template>
  <WorkspacePage v-if="studio" class="studio-page" :title="studio.name" :description="studio.description" document>
    <template #before-title>
      <RouterLink :to="returnLink.to" custom v-slot="{ href }">
        <a class="career-link" :href="href" @click="returnLink.onClick">Back to career</a>
      </RouterLink>
    </template>

    <div class="studio-document">
      <div v-if="studio.logo || studio.website || disclosureLabel(studio.disclosure)" class="studio-facts">
        <StudioLogo v-if="studio.logo" :image="studio.logo" />
        <p v-if="disclosureLabel(studio.disclosure)" class="studio-disclosure">{{ disclosureLabel(studio.disclosure) }}</p>
        <a v-if="studio.website" :href="studio.website" class="career-link">Studio website</a>
      </div>
      <ul v-if="roles.length" class="role-list" aria-label="Roles">
        <li v-for="role in roles" :key="role.role.id">
          <CareerRoleDetail :entry="role" :studio-disclosure="studio.disclosure" />
        </li>
      </ul>
    </div>
  </WorkspacePage>
</template>

<style scoped src="./StudioPage.css"></style>
<style scoped src="./career-link.css"></style>

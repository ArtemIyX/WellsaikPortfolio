<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { routeForWorkspace, workspaces, type Workspace } from '@/router/routes'
import { catalog } from '@/domain/content/catalog'
import ActionButton from '@/ui/ActionButton.vue'
import UiIcon from '@/ui/UiIcon.vue'
defineProps<{ workspace?: Workspace; searchAvailable: boolean }>()
defineEmits<{ search: [event: MouseEvent] }>()
</script>

<template>
  <header class="header">
    <div class="header-inner">
      <RouterLink class="identity" :to="routeForWorkspace('overview')">
        {{ catalog.profile.name }}
      </RouterLink>
      <nav class="workspaces" aria-label="Workspaces">
        <RouterLink v-for="item in workspaces" :key="item.id" :to="routeForWorkspace(item.id)" custom v-slot="{ href, navigate }">
          <a
            :href="href"
            :aria-current="workspace === item.id ? 'page' : undefined"
            @click="navigate"
          >
            {{ item.label }}
          </a>
        </RouterLink>
      </nav>
      <ActionButton
        v-if="searchAvailable"
        class="search"
        variant="quiet"
        aria-label="Search projects"
        aria-keyshortcuts="Control+K Meta+K"
        @click="$emit('search', $event)"
      >
        <UiIcon name="search" />
        <span class="search-text">Search projects</span>
      </ActionButton>
    </div>
  </header>
</template>

<style scoped src="./AppHeader.css"></style>

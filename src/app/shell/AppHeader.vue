<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { DocumentReturnLink } from '@/app/navigation'
import { catalog } from '@/domain/content/catalog'
import { workspaces, type Workspace } from '@/router/routes'
import HeaderLink from './HeaderLink.vue'

defineProps<{ workspace?: Workspace; back?: DocumentReturnLink }>()
</script>

<template>
  <header class="header">
    <div class="header-inner" :class="{ 'header-with-back': back }">
      <HeaderLink class="identity" destination="overview">
        {{ catalog.profile.name }}
      </HeaderLink>
      <nav class="workspaces" aria-label="Workspaces">
        <HeaderLink
          v-for="item in workspaces"
          :key="item.id"
          :destination="item.id"
          :active="workspace === item.id"
        >
          <span class="workspace-label">
            {{ item.label }}
          </span>
        </HeaderLink>
      </nav>
      <RouterLink v-if="back" v-slot="{ href }" :to="back.to" custom>
        <a
          class="masthead-back"
          :href="href"
          :aria-label="'Back to ' + back.workspace"
          @click="back.onClick"
        >
          <span class="back-chevron" aria-hidden="true"></span>
          Back
        </a>
      </RouterLink>
    </div>
  </header>
</template>

<style scoped src="./AppHeader.css"></style>

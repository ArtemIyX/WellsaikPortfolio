<script setup lang="ts">
import { catalog } from '@/domain/content/catalog'
import { workspaces, type Workspace } from '@/router/routes'
import HeaderLink from './HeaderLink.vue'

defineProps<{ workspace?: Workspace }>()
</script>

<template>
  <header class="header">
    <div class="header-inner">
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
    </div>
  </header>
</template>

<style scoped src="./AppHeader.css"></style>

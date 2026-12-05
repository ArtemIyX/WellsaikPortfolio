<script setup lang="ts">
import { routeForWorkspace } from '@/router/routes'
import TextLink from '@/ui/TextLink.vue'
import WorkspacePage from './WorkspacePage.vue'
</script>

<template>
  <WorkspacePage title="Page not found" description="The address does not match a page in this portfolio.">
    <div class="workspace-content">
      <TextLink :to="routeForWorkspace('overview')">Go to overview</TextLink>
      <TextLink :to="routeForWorkspace('projects')">Browse projects</TextLink>
    </div>
  </WorkspacePage>
</template>

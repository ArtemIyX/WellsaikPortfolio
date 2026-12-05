<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useActionNavigation } from '@/app/navigation/useActionNavigation'
import { routeForWorkspace, type Workspace } from '@/router/routes'
import { useControlPress } from '@/ui/useControlPress'

defineOptions({ inheritAttrs: false })

defineProps<{ destination: Workspace; active?: boolean }>()

const { activate, pending } = useActionNavigation()
const { pressed, pressEvents } = useControlPress()
</script>

<template>
  <RouterLink v-slot="{ href, navigate }" :to="routeForWorkspace(destination)" custom>
    <a
      v-bind="$attrs"
      :href="href"
      :aria-current="active ? 'page' : undefined"
      :aria-busy="pending || undefined"
      :data-pressed="pressed || undefined"
      v-on="pressEvents"
      @click="activate($event, routeForWorkspace(destination), navigate)"
    >
      <slot />
    </a>
  </RouterLink>
</template>

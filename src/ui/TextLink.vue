<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { useActionNavigation } from '@/app/navigation/useActionNavigation'
import UiIcon from './UiIcon.vue'
import { useControlPress } from './useControlPress'

defineOptions({ inheritAttrs: false })

withDefaults(
  defineProps<{
    to?: RouteLocationRaw
    href?: string
    variant?: 'text' | 'primary' | 'secondary' | 'quiet'
    target?: string
  }>(),
  { variant: 'text' },
)

const { activate, pending } = useActionNavigation()
const { pressed, pressEvents } = useControlPress()
</script>

<template>
  <RouterLink v-if="to !== undefined" v-slot="{ href: routeHref, navigate, isActive, isExactActive }" :to="to" custom>
    <a
      v-bind="$attrs"
      class="control"
      :class="{ 'router-link-active': isActive, 'router-link-exact-active': isExactActive }"
      :data-variant="variant"
      :data-pressed="pressed || undefined"
      v-on="pressEvents"
      :href="routeHref"
      :target="target"
      :rel="target === '_blank' ? 'noopener noreferrer' : undefined"
      :aria-current="isExactActive ? 'page' : undefined"
      :aria-busy="pending || undefined"
      @click="activate($event, to, navigate, variant !== 'text' && target !== '_blank')"
    >
      <slot />
      <UiIcon v-if="pending" class="control-loading" name="loading" />
    </a>
  </RouterLink>
  <a
    v-else-if="href"
    v-bind="$attrs"
    class="control"
    :data-variant="variant"
    :data-pressed="pressed || undefined"
    v-on="pressEvents"
    :href="href"
    :target="target"
    :rel="target === '_blank' ? 'noopener noreferrer' : undefined"
  >
    <slot />
  </a>
</template>

<style scoped src="./control.css"></style>

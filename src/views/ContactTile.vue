<script setup lang="ts">
import { useControlPress } from '@/ui/useControlPress'

defineProps<{ href: string }>()
const { pressed, pressEvents } = useControlPress()
</script>

<template>
  <a class="contact-tile" :href="href" :data-pressed="pressed || undefined" v-on="pressEvents">
    <slot />
  </a>
</template>

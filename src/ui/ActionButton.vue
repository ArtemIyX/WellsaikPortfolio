<script setup lang="ts">
import { useControlPress } from './useControlPress'

const { pressed, pressEvents } = useControlPress()

const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'quiet'
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
    busy?: boolean
  }>(),
  { variant: 'secondary', type: 'button' },
)
const emit = defineEmits<{ click: [event: MouseEvent] }>()

function activate(event: MouseEvent) {
  if (props.busy || props.disabled) {
    event.preventDefault()
    return
  }
  emit('click', event)
}
</script>

<template>
  <button
    class="control"
    :data-variant="variant"
    :data-pressed="pressed || undefined"
    v-on="pressEvents"
    :type="type"
    :disabled="disabled"
    :aria-disabled="busy || undefined"
    :aria-busy="busy || undefined"
    @click="activate"
  >
    <slot />
  </button>
</template>

<style scoped src="./control.css"></style>

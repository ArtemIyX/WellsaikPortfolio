<script setup lang="ts">
import { useId, useTemplateRef, watch } from 'vue'
import ActionButton from './ActionButton.vue'

withDefaults(
  defineProps<{ title: string; description?: string; closeLabel?: string }>(),
  { closeLabel: 'Close' },
)
const open = defineModel<boolean>('open', { default: false })
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const id = useId()

watch([open, dialog], ([shouldOpen, element]) => {
  if (!element) return
  if (shouldOpen && !element.open) {
    element.showModal()
    element.querySelector<HTMLElement>('[data-dialog-initial-focus]')?.focus()
  } else if (!shouldOpen && element.open) {
    element.close()
  }
}, { flush: 'post' })

function syncClosed() {
  if (!dialog.value?.open) open.value = false
}
</script>

<template>
  <dialog
    ref="dialog"
    class="dialog"
    :aria-labelledby="`${id}-heading`"
    :aria-describedby="description ? `${id}-description` : undefined"
    @cancel.prevent="open = false"
    @close="syncClosed"
  >
    <header class="dialog-header">
      <h2 :id="`${id}-heading`">{{ title }}</h2>
      <ActionButton variant="quiet" @click="open = false">{{ closeLabel }}</ActionButton>
    </header>
    <p v-if="description" :id="`${id}-description`" class="dialog-description">
      {{ description }}
    </p>
    <div class="dialog-body"><slot /></div>
    <footer v-if="$slots.actions" class="dialog-actions"><slot name="actions" /></footer>
  </dialog>
</template>

<style scoped src="./BaseDialog.css"></style>

<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { copyText } from '@/lib/clipboard'
import ActionButton from '@/ui/ActionButton.vue'

const props = withDefaults(
  defineProps<{ code: string; language: string; title?: string; description?: string }>(),
  { title: 'Source code' },
)
const text = useTemplateRef<HTMLElement>('text')
const copying = ref(false)
const feedback = ref('')
let generation = 0

watch(() => props.code, () => {
  generation++
  copying.value = false
  feedback.value = ''
})

onBeforeUnmount(() => { generation++ })

async function copyCode() {
  if (copying.value) return
  const attempt = ++generation
  copying.value = true
  feedback.value = ''
  const copied = await copyText(props.code)
  if (attempt !== generation) return

  copying.value = false
  if (copied) {
    feedback.value = 'Code copied.'
    return
  }

  const selection = globalThis.getSelection?.()
  if (selection && text.value) {
    const range = document.createRange()
    range.selectNodeContents(text.value)
    selection.removeAllRanges()
    selection.addRange(range)
    feedback.value = 'Clipboard access unavailable. Copy the selected code manually.'
  } else {
    feedback.value = 'Clipboard access unavailable. Select and copy the code manually.'
  }
}
</script>

<template>
  <section class="project-code">
    <div class="code-header">
      <h2>{{ title }}</h2>
      <ActionButton :busy="copying" @click="copyCode">Copy code</ActionButton>
    </div>
    <p v-if="description" class="description">{{ description }}</p>
    <pre tabindex="0" :aria-label="language + ' code'"><code ref="text">{{ code }}</code></pre>
    <p v-if="feedback" class="feedback" role="status">{{ feedback }}</p>
  </section>
</template>

<style scoped src="./ProjectCode.css"></style>

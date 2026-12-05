<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'
import '@/features/projects/compact-plugin-examples.css'

defineOptions({ name: 'BlueprintExtendedTypesUnrealPresentation' })
defineProps<CustomPresentationProps>()

const input = ref('65535')
const format = new Intl.NumberFormat('en')
const parsed = computed(() => {
  const raw = input.value.trim()
  const value = Number(raw)
  if (!/^\+?\d+$/.test(raw) || !Number.isSafeInteger(value) || value > 65535) return null
  return value
})
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-examples plugin-blueprint-extended-types"
    example-title="Try parsing a UInt16"
    example-description="Type an integer to see the example Try Parse result. A UInt16 accepts values from 0 to 65,535."
    workflow="The wrapper nodes validate parsing and narrowing conversions. They also expose comparisons and range operations. UInt64 uses decimal strings in Blueprint where necessary to preserve its full range."
    use-case="Use a wrapper when a field needs the same limits as its native counterpart. For example, a UInt16 field can reject a quantity outside its supported range before passing it on."
  >
    <div class="integer">
      <div>
        <label for="parse-value">Decimal input</label>
        <input
          id="parse-value"
          v-model="input"
          type="text"
          inputmode="numeric"
          autocomplete="off"
        />
      </div>
      <div class="parse-node"><small>Blueprint node</small><strong>Try Parse UInt16</strong></div>
      <div>
        <small>Result</small>
        <output for="parse-value" :class="{ invalid: parsed === null }">
          {{ parsed === null ? 'Invalid · Output reset to 0' : 'Valid · ' + format.format(parsed) }}
        </output>
      </div>
    </div>
    <p class="feedback">Try <code>65536</code> to see an out-of-range value.</p>
  </CompactPluginLayout>
</template>

<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'
import '@/features/projects/compact-plugin-examples.css'

defineOptions({ name: 'ActorPoolUnrealPresentation' })
defineProps<CustomPresentationProps>()

const active = ref(false)
const status = ref('Actor 01 is available.')
const take = useTemplateRef<HTMLButtonElement>('take')
const release = useTemplateRef<HTMLButtonElement>('release')

async function setPool(value: boolean) {
  active.value = value
  status.value = value ? 'Actor 01 is active.' : 'Actor 01 is back in the pool.'
  await nextTick()
  const nextControl = value ? release.value : take.value
  nextControl?.focus()
}
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-examples plugin-actor-pool"
    example-title="Reuse the same actor instance"
    example-description="Take an actor, return it, and take it again to see the same instance move between the pool and active use."
    workflow="Initialize a pool for actors that implement the poolable interface. Activation and deactivation hooks let each actor reset its state before reuse."
    use-case="Use it for short-lived actors that are created frequently during gameplay. Reusing an instance cuts repeated instantiation work, with sizing and behavior configured for your game."
  >
    <div class="pool">
      <div :class="{ 'has-actor': !active }">
        <small>Available</small><strong>{{ active ? 'Empty' : 'Impact FX 01' }}</strong>
      </div>
      <div :class="{ 'has-actor': active }">
        <small>Active</small><strong>{{ active ? 'Impact FX 01' : 'Empty' }}</strong>
      </div>
    </div>
    <div class="factory-actions">
      <button ref="take" type="button" :disabled="active" @click="setPool(true)">Take actor</button>
      <button ref="release" type="button" :disabled="!active" @click="setPool(false)">
        Return actor
      </button>
    </div>
    <p class="feedback" role="status">{{ status }}</p>
  </CompactPluginLayout>
</template>

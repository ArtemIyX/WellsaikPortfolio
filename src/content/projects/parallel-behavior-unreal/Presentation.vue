<script setup lang="ts">
import type { CustomPresentationProps } from '@/domain/content/document-types'
import CompactPluginLayout from '@/features/projects/CompactPluginLayout.vue'
import '@/features/projects/compact-plugin-examples.css'

defineOptions({ name: 'ParallelBehaviorUnrealPresentation' })
defineProps<CustomPresentationProps>()
</script>

<template>
  <CompactPluginLayout
    :project="project"
    class="plugin-examples plugin-parallel-behavior"
    example-title="Layer behaviors on a single AI controller"
    example-description="Separate responsibilities across trees while each tree reads and writes its own Blackboard."
    workflow="The manager component can start configured trees automatically. Named IDs let Blueprint or C++ callers add, stop, restart, or remove individual trees."
    use-case="Give a guard separate combat, movement, and dialogue logic. Each tree can track its own state without overwriting keys in another tree’s Blackboard."
  >
    <div class="ai" role="group" aria-label="Three trees managed by one AI controller">
      <div class="ai-root">Guard AI Controller<small>Parallel Behavior Manager</small></div>
      <ul class="ai-branches">
        <li>
          <strong>Combat Tree</strong><span>Combat Blackboard</span><code>Target = Player</code>
        </li>
        <li>
          <strong>Locomotion Tree</strong><span>Locomotion Blackboard</span
          ><code>PatrolPoint = Gate</code>
        </li>
        <li>
          <strong>Dialogue Tree</strong><span>Dialogue Blackboard</span><code>CanGreet = true</code>
        </li>
      </ul>
    </div>
  </CompactPluginLayout>
</template>

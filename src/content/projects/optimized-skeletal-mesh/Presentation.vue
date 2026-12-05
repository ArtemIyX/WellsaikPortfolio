<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import ProjectRepositoryTitle from '@/features/projects/ProjectRepositoryTitle.vue'
import TechnicalProjectLayout from '@/features/projects/TechnicalProjectLayout.vue'

defineOptions({ name: 'OptimizedSkeletalMeshPresentation' })
defineProps<CustomPresentationProps>()

const facts = ['Unreal Engine 5.7', 'C++', 'HLSL', 'GPU Skinning', 'Instancing', 'LOD Batching']

// Illustrative diagram positions, in percentages of the panel.
const placements = [
  { group: 'a', from: [14, 25], to: [16, 33], pose: -29 },
  { group: 'a', from: [62, 33], to: [35, 33], pose: 13 },
  { group: 'a', from: [30, 66], to: [16, 63], pose: 26 },
  { group: 'a', from: [82, 72], to: [35, 63], pose: -9 },
  { group: 'b', from: [42, 19], to: [65, 33], pose: 18 },
  { group: 'b', from: [86, 23], to: [84, 33], pose: -20 },
  { group: 'b', from: [48, 73], to: [65, 63], pose: -11 },
  { group: 'b', from: [70, 58], to: [84, 63], pose: 30 },
]
const diagramInstances = placements.map(({ group, from, to, pose }, index) => ({
  id: index,
  group,
  style: {
    '--from-x': from[0] + '%',
    '--from-y': from[1] + '%',
    '--to-x': to[0] + '%',
    '--to-y': to[1] + '%',
    '--pose': pose + 'deg',
  },
}))

const scene = useTemplateRef<HTMLElement>('scene')
const running = ref(false)
let observer: IntersectionObserver | undefined

onMounted(() => {
  if (!scene.value || typeof IntersectionObserver === 'undefined') {
    running.value = true
    return
  }

  observer = new IntersectionObserver(
    ([entry]) => {
      running.value = Boolean(entry?.isIntersecting)
    },
    { threshold: 0.1 },
  )
  observer.observe(scene.value)
})

onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <TechnicalProjectLayout class="osm" :placeholder-color="project.placeholderColor">
    <header class="hero">
      <div>
        <ProjectRepositoryTitle :project="project" />
        <p class="lede">
          Batch visible skeletal mesh instances while preserving their individual poses. A shared
          Unreal renderer submits the batches and skins each instance in a custom GPU vertex
          factory.
        </p>
        <ul class="facts" role="list">
          <li v-for="fact in facts" :key="fact">{{ fact }}</li>
        </ul>
      </div>
      <div class="placeholder hero-cover" aria-hidden="true" />
    </header>

    <section class="walkthrough" aria-labelledby="skinning-walkthrough">
      <header>
        <h2 id="skinning-walkthrough">One batch, many poses</h2>
        <p class="description">
          Follow a batch from visible instances to individually skinned vertices. Characters are
          grouped for rendering while their animation state stays per instance.
        </p>
      </header>

      <figure ref="scene" class="figure-frame" :data-running="running || undefined">
        <div class="diagram" aria-hidden="true">
          <div class="zone">Mesh A · LOD 0</div>
          <div class="zone zone-b">Mesh B · LOD 1</div>
          <span
            v-for="instance in diagramInstances"
            :key="instance.id"
            class="instance"
            :class="{ 'instance-b': instance.group === 'b' }"
            :style="instance.style"
            ><span class="bones"><span class="joint" /></span
          ></span>
        </div>

        <ol class="phases" role="list">
          <li>
            <h3>Group visible instances</h3>
            <p>
              The scene proxy groups by mesh and material override. Visibility, LOD, and sections
              determine which draws are submitted.
            </p>
          </li>
          <li>
            <h3>Upload bone palettes</h3>
            <p>
              Pack each instance’s bone matrices into the render buffer. The draw points to the
              right palette offset and section bone map.
            </p>
          </li>
          <li>
            <h3>Skin on the GPU</h3>
            <p>
              The vertex factory combines the selected matrices using the mesh’s skin weights, so
              instances can animate independently within a batch.
            </p>
          </li>
        </ol>
        <figcaption>
          Illustration of render grouping. The instances keep their world positions during actual
          rendering.
        </figcaption>
      </figure>
    </section>

    <section class="lower" aria-label="Runtime details">
      <article>
        <h3>Handle-based instances</h3>
        <p>
          Gameplay registers skeletal meshes with the world subsystem and updates transforms,
          animation, and attachments through instance handles.
        </p>
      </article>
      <article>
        <h3>Independent animation</h3>
        <p>
          Instances can play different sequences or sample at different rates. Lower sampling rates
          trade animation smoothness for less pose work.
        </p>
      </article>
      <article>
        <h3>Rendering scope</h3>
        <p>
          The custom skinning path excludes cloth and morph targets. Different mesh, material, and
          LOD groups require separate batches.
        </p>
      </article>
    </section>
  </TechnicalProjectLayout>
</template>

<style scoped src="./presentation.css"></style>

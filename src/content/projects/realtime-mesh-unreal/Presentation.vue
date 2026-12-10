<script setup lang="ts">
import { computed } from 'vue'
import { assetUrl } from '@/domain/content/catalog'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import ProjectRepositoryTitle from '@/features/projects/ProjectRepositoryTitle.vue'
import TechnicalProjectLayout from '@/features/projects/TechnicalProjectLayout.vue'

defineOptions({ name: 'RealtimeMeshUnrealPresentation' })
const props = defineProps<CustomPresentationProps>()
const coverUrl = computed(() => assetUrl(props.project.catalogCovers?.list))

const facts = ['Unreal Engine 5', 'C++', 'Mesh Streams', 'Runtime Geometry', 'Collision']
const steps = [
  {
    title: 'Build the mesh streams',
    description:
      'Pack positions, triangle indices, and any other vertex attributes into a stream set. The simple mesh API can also build the streams from a higher-level mesh description.',
  },
  {
    title: 'Update a section group',
    description:
      'Create or update the group by key. Sections describe which range of geometry to draw and whether it contributes collision.',
  },
  {
    title: 'Commit the render commands',
    description:
      'Send the batched commands to the render proxy. The returned future reports the update status.',
  },
]
</script>

<template>
  <TechnicalProjectLayout class="rpm">
    <header class="hero">
      <div>
        <ProjectRepositoryTitle :project="project" />
        <p class="lede">
          A walkthrough of RealtimeMeshComponent’s runtime geometry updates. Follow mesh data from
          vertex and index streams to the render proxy.
        </p>
        <ul class="facts" role="list">
          <li v-for="fact in facts" :key="fact">{{ fact }}</li>
        </ul>
      </div>
      <img
        v-if="coverUrl"
        class="hero-cover"
        :src="coverUrl"
        alt="Wireframe illustration of a triangulated surface"
        width="720"
        height="360"
      />
    </header>

    <section class="workflow" aria-labelledby="mesh-workflow">
      <div>
        <header>
          <h2 id="mesh-workflow">How a mesh update reaches the renderer</h2>
          <p>
            Data enters as streams, gets attached to a keyed section group, then reaches the scene
            proxy through a batch of render commands.
          </p>
        </header>
        <ol class="steps" role="list">
          <li v-for="step in steps" :key="step.title">
            <div>
              <h3>{{ step.title }}</h3>
              <p>{{ step.description }}</p>
            </div>
          </li>
        </ol>
      </div>
      <aside class="side" aria-label="Collision and project credit">
        <article>
          <h2>Collision path</h2>
          <p>
            Sections with collision enabled can contribute triangle data to the collision mesh. The
            visual mesh follows the render update above.
          </p>
        </article>
        <article>
          <h2>Project credit</h2>
          <p>
            This repository is a fork of TriAxis Games’ RealtimeMeshComponent. The plugin descriptor
            credits Chris Conway (Koderz).
          </p>
        </article>
      </aside>
    </section>
  </TechnicalProjectLayout>
</template>

<style src="./presentation.css"></style>

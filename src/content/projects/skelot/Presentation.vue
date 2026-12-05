<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import ProjectRepositoryTitle from '@/features/projects/ProjectRepositoryTitle.vue'
import TechnicalProjectLayout from '@/features/projects/TechnicalProjectLayout.vue'

defineOptions({ name: 'SKELOTPresentation' })
defineProps<CustomPresentationProps>()

const facts = ['Unreal Engine 5', 'C++', 'Skeletal Instancing', 'GPU Skinning', 'Archived Source']
const assets = ['Skeletal mesh', 'Animation frames', 'Render parameters']
const batches = ['Mesh A · LOD 0', 'Mesh B · LOD 1', 'Mesh A · LOD 2']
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
  <TechnicalProjectLayout class="skelot" :placeholder-color="project.placeholderColor">
    <header class="hero">
      <div>
        <ProjectRepositoryTitle :project="project" />
        <p class="lede">
          An instanced rendering pipeline for crowds of animated skeletal meshes in Unreal. SKELOT
          shares sequence data across instances, organizes them into spatial clusters, and renders
          batches with GPU skinning.
        </p>
        <ul class="facts" role="list">
          <li v-for="fact in facts" :key="fact">{{ fact }}</li>
        </ul>
      </div>

      <section class="benchmark" aria-labelledby="skelot-benchmark">
        <h2 id="skelot-benchmark">Sequence-driven crowd test</h2>
        <dl class="metrics">
          <div>
            <dt>Entities</dt>
            <dd>10,000</dd>
          </div>
          <div>
            <dt>Frame rate</dt>
            <dd>60 FPS</dd>
          </div>
        </dl>
        <p class="scope">
          The test used sequence playback without Animation Blueprints, IK, or procedural pose
          generation.
        </p>
      </section>
    </header>

    <section class="walkthrough" aria-labelledby="skelot-pipeline">
      <header>
        <h2 id="skelot-pipeline">How SKELOT draws a crowd</h2>
        <p>
          Follow shared animation data through per-instance state, spatial clusters, batched draws,
          and the vertex factory.
        </p>
      </header>

      <figure ref="scene" class="frame" :data-running="running || undefined">
        <ol class="pipeline" role="list">
          <li class="stage">
            <div class="visual" aria-hidden="true">
              <div class="asset-stack">
                <span v-for="asset in assets" :key="asset">{{ asset }}</span>
              </div>
            </div>
            <div class="stage-copy">
              <h3>Shared assets</h3>
              <p>
                Prepare mesh LODs and an animation collection. Many instances can reference the same
                animation data.
              </p>
            </div>
          </li>
          <li class="stage">
            <div class="visual" aria-hidden="true">
              <div class="clusters">
                <span v-for="cluster in 4" :key="cluster" class="cluster">
                  <span v-for="dot in 6" :key="dot" class="dot" />
                </span>
              </div>
            </div>
            <div class="stage-copy">
              <h3>Instance state and clusters</h3>
              <p>
                The runtime stores transforms and animation frame indices in a structure of arrays.
                Render settings and spatial tiles determine each instance’s cluster.
              </p>
            </div>
          </li>
          <li class="stage">
            <div class="visual" aria-hidden="true">
              <div class="batches">
                <div v-for="batch in batches" :key="batch" class="batch">
                  <span>{{ batch }}</span
                  ><span class="batch-mark" />
                </div>
              </div>
            </div>
            <div class="stage-copy">
              <h3>Build draw batches</h3>
              <p>
                The legacy path checks visibility, selects LODs, and submits groups of visible
                instances as mesh and LOD batches.
              </p>
            </div>
          </li>
          <li class="stage">
            <div class="visual" aria-hidden="true">
              <div class="poses"><span v-for="pose in 3" :key="pose" class="pose" /></div>
            </div>
            <div class="stage-copy">
              <h3>Skin on the GPU</h3>
              <p>
                The vertex factory uses the instance’s selected frame and mesh skin weights to
                deform vertices for that draw.
              </p>
            </div>
          </li>
        </ol>
        <figcaption>
          Illustration of the sequence-driven legacy rendering path. Clusters and batch labels are
          examples.
        </figcaption>
      </figure>
    </section>

    <p class="attribution">
      Original plugin by UPO33. This page presents the archived SKELOT repository.
    </p>
  </TechnicalProjectLayout>
</template>

<style scoped src="./presentation.css"></style>

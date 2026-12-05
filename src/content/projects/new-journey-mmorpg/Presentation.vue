<script setup lang="ts">
import { onMounted, onUnmounted, useTemplateRef } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import ProjectGallery from '@/features/projects/media/ProjectGallery.vue'
import Tag from '@/ui/Tag.vue'

defineOptions({ name: 'EndlessWarPresentation' })
defineProps<Pick<CustomPresentationProps, 'project' | 'technologies'>>()

const presentation = useTemplateRef<HTMLElement>('presentation')
let observer: IntersectionObserver | undefined

const measurements = [
  {
    label: 'Authoritative server capacity',
    value: '100 → 1,500',
    context: 'Players on the same hardware after replacing collision and movement logic.',
  },
  {
    label: 'Entity tick budget',
    value: '4 ms',
    context: 'Processing budget for 10,000 entities on an eight-core server.',
  },
  {
    label: 'Bandwidth per player',
    value: '<50 kB/s',
    context: 'Custom TCP replication with delta compression, interest management, and level-of-detail updates.',
  },
]

onMounted(() => {
  const root = presentation.value
  if (!root || typeof IntersectionObserver === 'undefined') return
  observer = new IntersectionObserver((entries, currentObserver) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue
      target.classList.remove('waiting-to-reveal')
      currentObserver.unobserve(target)
    }
  }, { threshold: 0.1 })

  for (const section of root.children) {
    section.classList.add('waiting-to-reveal')
    observer.observe(section)
  }
})

onUnmounted(() => observer?.disconnect())
</script>

<template>
  <div ref="presentation" class="endless-war">
    <ProjectGallery
      v-if="project.gallery"
      :images="project.gallery"
      title="Inside Endless War"
      variant="carousel"
    />

    <section aria-labelledby="endless-war-performance">
      <h2 id="endless-war-performance">Multiplayer performance</h2>
      <div class="performance">
        <div class="performance-highlight">
          <dl class="headline-metric">
            <dt>Concurrent moving players</dt>
            <dd class="headline-value">1,000+</dd>
          </dl>
          <dl class="supporting-metrics">
            <div>
              <dt>Moving, animated entities</dt>
              <dd>10,000+</dd>
            </div>
            <div>
              <dt>Gameplay frame rate</dt>
              <dd>60 FPS</dd>
            </div>
          </dl>
        </div>
        <dl class="measurements">
          <div v-for="measurement in measurements" :key="measurement.label" class="measurement">
            <dt>{{ measurement.label }}</dt>
            <dd class="measurement-value">{{ measurement.value }}</dd>
            <dd class="measurement-context">{{ measurement.context }}</dd>
          </div>
        </dl>
      </div>
    </section>

    <section class="work" aria-labelledby="endless-war-work">
      <h2 id="endless-war-work">My work</h2>
      <p class="role">Senior Gameplay Programmer</p>
      <div class="work-grid">
        <div>
          <h3>Optimized Movement</h3>
          <p>I optimized movement and collision with custom logic that kept <strong>1,000+ moving players</strong> in sync during the same multiplayer session.</p>
        </div>
        <div>
          <h3>Entity simulation and rendering</h3>
          <p>I built a custom entity-component system (ECS) to manage <strong>10,000+ moving, animated entities</strong>. A custom rendering pipeline batched their drawing work on the GPU.</p>
        </div>
        <div>
          <h3>Optimized Niagara effects</h3>
          <p>I built a custom rendering system for Unreal Engine’s Niagara that could display <strong>1,000 flying effects at once</strong>.</p>
        </div>
        <div>
          <h3>Web User Interface</h3>
          <p>I integrated a web-based interface directly into the game and built a custom localization system to support multiple languages.</p>
        </div>
        <div>
          <h3>Multiplayer networking</h3>
          <p>I built a custom TCP networking layer for Unreal Engine. By sending only relevant world updates and compressing changes, it kept bandwidth below <strong>50 kB/s per player</strong>.</p>
        </div>
        <div>
          <h3>Gameplay Ability System</h3>
          <p>I built a reusable system that lets developers create new gameplay skills and define how each skill behaves, which visual effects it plays, and what it sounds like.</p>
        </div>
      </div>
      <div class="tools">
        <h3>Tools and technologies</h3>
        <ul role="list">
          <li v-for="technology in technologies" :key="technology.id">
            <Tag>{{ technology.id === 'unreal-engine' ? 'Unreal Engine 5.5' : technology.label }}</Tag>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<style scoped src="./presentation.css"></style>

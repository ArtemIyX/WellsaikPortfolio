<script setup lang="ts">
import { computed } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import Screenshot from './Screenshot.vue'

const props = defineProps<Pick<CustomPresentationProps, 'project'>>()
const board = computed(() => props.project.gallery?.find(({ caption }) => caption === 'Board'))
const turn = computed(() => props.project.gallery?.find(({ caption }) => caption === 'Turn'))
</script>

<template>
  <section class="work" aria-labelledby="rockbelt-work">
    <div>
      <h2 id="rockbelt-work">My work</h2>
      <p class="intro">I set myself a one-month deadline to ship a strategy game my friends could download and play together. I led programming, built the multiplayer, and optimized the Unreal Engine 5 build for modest hardware.</p>
    </div>

    <div class="features">
      <article class="feature">
        <Screenshot v-if="board" :image="board" label="Board" />
        <div class="feature-copy">
          <h3>Board tactics</h3>
          <p>Move or rotate one unit per turn within a two-point budget. Repositioning can trigger a shot, so direction and timing can change the board as much as movement does.</p>
        </div>
      </article>
      <article class="feature">
        <Screenshot v-if="turn" :image="turn" label="Turn" />
        <div class="feature-copy">
          <h3>Custom TCP multiplayer</h3>
          <p>I built custom TCP multiplayer for two to eight players so friends could host a session and take turns on the same board.</p>
        </div>
      </article>
    </div>

    <div class="notes">
      <article>
        <h3>Small Windows build</h3>
        <p>I kept the downloadable archive around 40 MB so friends could get into a match with a short download.</p>
      </article>
      <article>
        <h3>Performance on modest hardware</h3>
        <p>I optimized the game around low-end hardware. My test laptop reached 240+ FPS without a dedicated GPU.</p>
      </article>
    </div>
    <p class="credits">Programming · Artem Podorozhko / Game design · obychny_lis</p>
  </section>
</template>

<style scoped src="./presentation.css"></style>

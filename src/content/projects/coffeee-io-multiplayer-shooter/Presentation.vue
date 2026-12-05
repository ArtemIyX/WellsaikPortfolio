<script setup lang="ts">
import { computed } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'

defineOptions({ name: 'WarDefiPresentation' })

const props = defineProps<Pick<CustomPresentationProps, 'technologies'>>()
const stack = computed(() => props.technologies.map(({ label }) => label).join(' · '))
</script>

<template>
  <div class="wardefi-presentation">
    <section class="event" aria-labelledby="wardefi-event">
      <h2 id="wardefi-event">Played at DreamHack</h2>
      <p>Attendees got hands-on with WarDefi during the team's DreamHack showcase.</p>
    </section>

    <section class="work" aria-labelledby="wardefi-work">
      <h2 id="wardefi-work">My work</h2>
      <article class="feature">
        <h3><span class="match-size">5v5</span> Matchmaking</h3>
        <p>I wrote a custom TCP microservice that queued players and formed matches between two teams of five.</p>
      </article>
      <div class="work-copy">
        <div class="contributions">
          <article>
            <h3>Smart contract integration</h3>
            <p>I worked on the backend integration that connected WarDefi to crypto smart contracts.</p>
          </article>
          <article>
            <h3>Lag compensation</h3>
            <p>I helped build a custom system that accounted for network delay when resolving shots on the server.</p>
          </article>
          <article>
            <h3>Gameplay performance</h3>
            <p>I optimized C++ gameplay systems and Blueprint frameworks used by shooter mechanics, abilities, AI, and animation.</p>
          </article>
          <article>
            <h3>Profiles and inventory</h3>
            <p>I helped connect player-facing features, including profiles and inventory, to the game's backend services.</p>
          </article>
        </div>
        <p v-if="stack" class="stack">{{ stack }}</p>
      </div>
    </section>
  </div>
</template>

<style scoped src="./presentation.css"></style>

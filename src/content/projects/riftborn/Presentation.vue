<script setup lang="ts">
defineOptions({ name: 'RiftbornPresentation' })

const features = [
  {
    title: 'A deep combat system',
    description: 'I built a first-person combat system that supports blades, bows, and magic, with distinct playstyles shaped by character abilities and weapon choice.',
  },
  {
    title: 'Arenas with a 90s influence',
    description: 'The game brings a retro dark-fantasy look to multiplayer arena fights, with stone keeps and ruins setting the scene for its mix of melee and ranged combat.',
  },
]
</script>

<template>
  <section class="work" aria-labelledby="riftborn-work">
    <div>
      <h2 id="riftborn-work">My work</h2>
      <p class="intro">I built Riftborn from scratch in C++ with Unreal Engine 5. I brought the project to Steam as an experiment to see whether a playable demo could generate interest in a retro-styled multiplayer slasher.</p>
    </div>
    <div class="features">
      <article v-for="feature in features" :key="feature.title" class="feature">
        <div class="feature-copy">
          <h3>{{ feature.title }}</h3>
          <p>{{ feature.description }}</p>
        </div>
      </article>
    </div>
    <p class="stack">Unreal Engine 5 · C++ · Multiplayer · Steam</p>
  </section>

</template>

<style scoped src="./presentation.css"></style>

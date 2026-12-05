<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import ProjectRepositoryTitle from '@/features/projects/ProjectRepositoryTitle.vue'
import TechnicalProjectLayout from '@/features/projects/TechnicalProjectLayout.vue'
import { drawGeneration, drawTrace, drawWorld } from './terrain-preview'

defineOptions({ name: 'VoxelLandUnrealPresentation' })
defineProps<CustomPresentationProps>()

const stages = [
  {
    title: 'Height field',
    copy: 'The World Config reads TerrainHeight. Each horizontal position gets an elevation.',
  },
  {
    title: 'Voxel samples',
    copy: 'Sample the chunk in three dimensions. Density separates solid terrain from air.',
  },
  {
    title: 'Surface mesh',
    copy: 'Surface Nets uses the boundary between solid and air to build a continuous surface.',
  },
] as const
const world = useTemplateRef<HTMLCanvasElement>('world')
const generation = useTemplateRef<HTMLCanvasElement>('generation')
const trace = useTemplateRef<HTMLCanvasElement>('trace')
const pipeline = useTemplateRef<HTMLElement>('pipeline')
const autoWalk = ref(false)
const boundaries = ref(true)
const generationPlaying = ref(false)
const pipelinePlaying = ref(false)
const stage = ref(0)
const graphStep = ref(0)
const pipelinePosition = ref(0)
const selectedStage = computed(() => stages[stage.value] ?? stages[0])
const visibility = new Set<Element>()
let resizeObserver: ResizeObserver | undefined
let visibilityObserver: IntersectionObserver | undefined
let motion: MediaQueryList | undefined
let frame = 0
let previousFrame = 0
let walked = 0
let destination = 0
let generationTime = 0

function scheduleFrame() {
  if (!frame) {
    previousFrame = 0
    frame = requestAnimationFrame(animate)
  }
}

function paintWorld() {
  if (world.value) drawWorld(world.value, walked, boundaries.value)
}

function paintGeneration() {
  if (!generation.value) return
  const reveal = generationPlaying.value ? Math.min(1, generationTime / 1100) : 1
  drawGeneration(generation.value, stage.value, reveal)
}

function animate(time: number) {
  const elapsed = previousFrame ? time - previousFrame : 0
  if (previousFrame && elapsed < 30) {
    frame = requestAnimationFrame(animate)
    return
  }
  previousFrame = time
  const delta = Math.min(elapsed, 50)
  let active = false

  if (world.value && visibility.has(world.value)) {
    if (autoWalk.value) destination += delta * 0.0008
    if (autoWalk.value || walked !== destination) {
      const remaining = destination - walked
      walked += Math.abs(remaining) < 0.005 ? remaining : remaining * 0.2
      paintWorld()
      active = true
    }
  }

  if (generation.value && visibility.has(generation.value) && generationPlaying.value) {
    generationTime += delta
    if (generationTime >= 3200) {
      stage.value = (stage.value + 1) % stages.length
      generationTime = 0
    }
    graphStep.value = stage.value === 0 ? Math.min(2, Math.floor(generationTime / 370)) : 2
    if (generationTime < 1150) paintGeneration()
    active = true
  }

  if (pipeline.value && visibility.has(pipeline.value) && pipelinePlaying.value) {
    pipelinePosition.value = (pipelinePosition.value + (delta / 5500) * 100) % 100
    active = true
  }

  frame = active ? requestAnimationFrame(animate) : 0
}

function toggleWalk() {
  autoWalk.value = !autoWalk.value
  scheduleFrame()
}

function stepForward() {
  destination += 1.75
  if (motion?.matches) {
    walked = destination
    paintWorld()
  } else {
    scheduleFrame()
  }
}

function toggleBoundaries() {
  boundaries.value = !boundaries.value
  paintWorld()
}

function selectStage(index: number) {
  generationPlaying.value = false
  stage.value = index
  graphStep.value = 2
  paintGeneration()
}

function toggleGeneration() {
  generationPlaying.value = !generationPlaying.value
  if (generationPlaying.value) generationTime = 0
  paintGeneration()
  scheduleFrame()
}

function togglePipeline() {
  pipelinePlaying.value = !pipelinePlaying.value
  scheduleFrame()
}

function isRunning(start: number, end: number) {
  return pipelinePosition.value >= start && pipelinePosition.value < end
}

function applyMotionPreference() {
  if (!motion?.matches) return
  autoWalk.value = false
  generationPlaying.value = false
  pipelinePlaying.value = false
  walked = destination
  paintWorld()
  paintGeneration()
}

onMounted(() => {
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  generationPlaying.value = !motion.matches
  pipelinePlaying.value = !motion.matches
  graphStep.value = motion.matches ? 2 : 0
  motion.addEventListener('change', applyMotionPreference)

  resizeObserver = new ResizeObserver(() => {
    paintWorld()
    paintGeneration()
    if (trace.value) drawTrace(trace.value)
  })
  visibilityObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) visibility.add(entry.target)
      else visibility.delete(entry.target)
    }
    scheduleFrame()
  })
  for (const canvas of [world.value, generation.value, trace.value]) {
    if (canvas) resizeObserver.observe(canvas)
  }
  for (const preview of [world.value, generation.value, pipeline.value]) {
    if (preview) visibilityObserver.observe(preview)
  }
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  resizeObserver?.disconnect()
  visibilityObserver?.disconnect()
  motion?.removeEventListener('change', applyMotionPreference)
})
</script>

<template>
  <TechnicalProjectLayout class="voxel" :placeholder-color="project.placeholderColor">
    <header>
      <ProjectRepositoryTitle :project="project" />
      <p class="lede">
        A graph-driven terrain engine for Unreal. Author the shape of the world in the editor, then
        stream it around the player in real time.
      </p>
      <ul class="meta">
        <li>Unreal Engine 5.7</li>
        <li>C++</li>
        <li>Surface Nets</li>
        <li>Chunk streaming</li>
      </ul>
    </header>

    <section aria-labelledby="world-title">
      <div class="head">
        <div>
          <h2 id="world-title">The world follows the player</h2>
          <p>Move through the terrain and watch chunk detail change with distance.</p>
        </div>
      </div>
      <figure class="demo-surface">
        <div class="map-tools" role="group" aria-label="Terrain controls">
          <div class="controls">
            <button
              class="control control-primary"
              type="button"
              id="walk"
              :aria-pressed="autoWalk"
              @click="toggleWalk"
            >
              <svg class="play-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m8 5 12 7-12 7Z" /></svg
              ><svg class="pause-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 5v14m6-14v14" /></svg
              ><span>Auto-walk</span></button
            ><button class="control control-quiet" type="button" id="advance" @click="stepForward">
              <svg class="" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m5 5 10 7-10 7Zm14 0v14" /></svg
              ><span>Step forward</span>
            </button>
          </div>
          <button
            class="control control-toggle"
            type="button"
            id="outlines"
            :aria-pressed="boundaries"
            @click="toggleBoundaries"
          >
            <svg class="" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="4" y="4" width="16" height="16" rx="2" />
              <path d="M12 4v16M4 12h16" /></svg
            ><span>Chunk boundaries</span><span class="toggle-track" aria-hidden="true"></span>
          </button>
        </div>
        <div class="world-view">
          <span class="world-note">Player-centered view · illustrative</span
          ><canvas
            ref="world"
            id="world"
            role="img"
            aria-label="Isometric terrain with high-detail voxel chunks near the centered player, coarser chunks farther out, and non-voxel meshes at the horizon."
          ></canvas>
        </div>
        <figcaption>
          <ul class="legend">
            <li>
              <strong><span class="swatch"></span>LOD 0 · Near</strong>Finest voxel mesh
            </li>
            <li>
              <strong><span class="swatch"></span>LOD 1 · Mid</strong>Coarser voxel mesh
            </li>
            <li>
              <strong><span class="swatch"></span>LOD 2 · Far</strong>Low-detail voxel mesh
            </li>
            <li>
              <strong><span class="swatch"></span>Horizon proxy</strong>Visual-only, non-voxel mesh
            </li>
          </ul>
        </figcaption>
      </figure>
    </section>

    <section aria-labelledby="generation-title">
      <div class="head">
        <div>
          <h2 id="generation-title">From graph to terrain</h2>
          <p>
            A Rolling Hills example. Follow the height signal into a chunk and watch Surface Nets
            form its mesh.
          </p>
        </div>
        <button
          class="control control-play"
          type="button"
          id="generation-play"
          :aria-pressed="generationPlaying"
          @click="toggleGeneration"
        >
          <svg class="play-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m8 5 12 7-12 7Z" /></svg
          ><svg class="pause-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5v14m6-14v14" /></svg
          ><span>{{ generationPlaying ? 'Pause generation' : 'Play generation' }}</span>
        </button>
      </div>
      <div class="demo-surface">
        <div class="generation">
          <div class="graph" aria-label="Illustrative terrain graph">
            <h3>Example terrain graph</h3>
            <div class="node-tree">
              <div class="node" :class="{ lit: graphStep === 0 }">
                Fractal noise<small>Broad hills</small>
              </div>
              <span class="wire" aria-hidden="true"></span>
              <div class="node" :class="{ lit: graphStep === 0 }">
                Detail noise<small>Smaller ridges</small>
              </div>
              <span class="wire" aria-hidden="true"></span>
              <div class="node node-blend" :class="{ lit: graphStep === 1 }">
                Blend &amp; remap<small>Set elevation range</small>
              </div>
              <div class="node node-output" :class="{ lit: graphStep === 2 }">
                Float output<small>TerrainHeight</small>
              </div>
            </div>
          </div>
          <div class="stage">
            <canvas
              ref="generation"
              id="generation"
              role="img"
              aria-label="One chunk shown as a height field, a solid voxel sample volume, or an extracted surface mesh."
            ></canvas>
            <div class="stage-readout">
              <strong class="stage-tag" id="stage-title">{{ selectedStage.title }}</strong>
              <p>{{ selectedStage.copy }}</p>
            </div>
          </div>
        </div>
        <div class="steps">
          <div
            class="step-rail"
            role="group"
            aria-label="Generation steps"
            :style="{ '--active': stage }"
          >
            <button
              v-for="(step, index) in stages"
              :key="step.title"
              type="button"
              :aria-pressed="stage === index"
              @click="selectStage(index)"
            >
              {{ step.title }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <section aria-labelledby="render-title">
      <div class="head">
        <div>
          <h2 id="render-title">Streaming within a frame budget</h2>
          <p>
            Keep chunk generation on workers. Commit ready chunks in bounded batches so a burst of
            new terrain doesn’t fill a frame.
          </p>
        </div>
        <button
          class="control control-play"
          type="button"
          id="pipeline-play"
          :aria-pressed="pipelinePlaying"
          @click="togglePipeline"
        >
          <svg class="play-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m8 5 12 7-12 7Z" /></svg
          ><svg class="pause-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5v14m6-14v14" /></svg
          ><span>{{ pipelinePlaying ? 'Pause pipeline' : 'Play pipeline' }}</span>
        </button>
      </div>
      <div class="demo-surface">
        <div
          class="timeline"
          ref="pipeline"
          aria-label="Example work scheduled across the game thread, workers, and render thread"
        >
          <div class="lanes">
            <div class="lane">
              <strong>Game thread</strong>
              <div class="track">
                <span
                  class="task"
                  :class="{ active: isRunning(0, 23) }"
                  style="--start: 0%; --length: 23%"
                  >Queue LODs</span
                ><span
                  class="task"
                  :class="{ active: isRunning(65, 86) }"
                  style="--start: 65%; --length: 21%"
                  >Commit ready</span
                >
              </div>
            </div>
            <div class="lane">
              <strong>Workers</strong>
              <div class="track">
                <span
                  class="task worker"
                  :class="{ active: isRunning(14, 38) }"
                  style="--start: 14%; --length: 24%"
                  >Sample field</span
                ><span
                  class="task worker"
                  :class="{ active: isRunning(38, 65) }"
                  style="--start: 38%; --length: 27%"
                  >Build mesh</span
                >
              </div>
            </div>
            <div class="lane">
              <strong>Render thread</strong>
              <div class="track">
                <span
                  class="task"
                  :class="{ active: isRunning(76, 100) }"
                  style="--start: 76%; --length: 24%"
                  >Upload &amp; draw</span
                >
              </div>
            </div>
          </div>
          <div class="sweep" aria-hidden="true">
            <span :style="{ left: pipelinePosition + '%' }" />
          </div>
        </div>
        <div class="perf">
          <div>
            <strong class="fps">120 FPS</strong>
            <p>Target frame budget · 8.33 ms</p>
            <p>Game-thread time is one part of that budget.</p>
          </div>
          <figure class="trace">
            <figcaption>Game thread frame time</figcaption>
            <canvas
              ref="trace"
              id="trace"
              role="img"
              aria-label="Illustrative game-thread frame times remain near 3 milliseconds across the sample, below the 8.33 millisecond frame budget."
            ></canvas>
          </figure>
        </div>
      </div>
      <p class="annotation">
        Example scheduling and simulated frame times. Engine captures would show how the game thread
        behaves while streaming a real world.
      </p>
    </section>
  </TechnicalProjectLayout>
</template>

<style scoped src="./presentation.css"></style>

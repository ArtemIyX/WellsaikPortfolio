<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { assetRecord, assetUrl } from '@/domain/content/catalog'
import type { VideoRef } from '@/domain/content/schema'
import ActionButton from '@/ui/ActionButton.vue'
import Skeleton from '@/ui/Skeleton.vue'

const props = defineProps<{ video: VideoRef; preview?: boolean }>()
const source = computed(() => {
  const record = assetRecord(props.video.assetId)
  const url = assetUrl(props.video.assetId)
  return record?.kind === 'video' && url ? { ...record, url } : undefined
})
const poster = computed(() => assetUrl(props.video.poster))
const captions = computed(() => assetUrl(props.video.captions))
const phase = ref<'idle' | 'pending' | 'ready' | 'error'>('idle')
const attempt = ref(0)
const player = useTemplateRef<HTMLVideoElement>('player')
let deadline: ReturnType<typeof setTimeout> | undefined

function clearDeadline() {
  if (deadline !== undefined) clearTimeout(deadline)
  deadline = undefined
}

function settle(next: 'idle' | 'ready' | 'error') {
  clearDeadline()
  phase.value = next
}

function startMetadataLoad() {
  if (phase.value === 'pending') return
  phase.value = 'pending'
  deadline = setTimeout(() => settle('error'), 12_000)
}

watch(source, () => settle('idle'))
watch(player, (video) => {
  if (!video) return
  if (video.readyState >= video.HAVE_METADATA) settle('ready')
  else if (video.networkState === video.NETWORK_LOADING) startMetadataLoad()
}, { flush: 'post' })
onBeforeUnmount(clearDeadline)

function releasePending() {
  if (phase.value === 'pending') settle('idle')
}

function onSuspend() {
  if (player.value?.paused) releasePending()
}

function onPlay() {
  if (phase.value !== 'ready') startMetadataLoad()
}

function onPause() {
  const video = player.value
  if (video && video.networkState !== video.NETWORK_LOADING) releasePending()
}

function retry() {
  attempt.value++
  settle('idle')
}
</script>

<template>
  <section v-if="source" class="project-video">
    <h2 v-if="!preview">{{ video.title }}</h2>
    <div v-if="phase === 'error'" class="video-error">
      <p role="status">Video could not load.</p>
      <ActionButton @click="retry">Retry video</ActionButton>
    </div>
    <div v-else class="player">
      <video
        :key="source.url + ':' + attempt"
        ref="player"
        :src="source.url"
        :width="source.width"
        :height="source.height"
        :poster="poster"
        :aria-label="video.title"
        controls
        playsinline
        preload="metadata"
        @loadstart="startMetadataLoad"
        @suspend="onSuspend"
        @abort="releasePending"
        @play="onPlay"
        @pause="onPause"
        @loadedmetadata="settle('ready')"
        @error="settle('error')"
      >
        <track
          v-if="captions"
          :src="captions"
          kind="captions"
          label="English"
          srclang="en"
          :default="video.audio === 'meaningful'"
        >
      </video>
      <Skeleton v-if="phase === 'pending'" layout="list" label="Loading video" />
    </div>
    <details v-if="$slots.transcript" class="transcript">
      <summary>Transcript</summary>
      <slot name="transcript" />
    </details>
  </section>
</template>

<style scoped src="./ProjectVideo.css"></style>

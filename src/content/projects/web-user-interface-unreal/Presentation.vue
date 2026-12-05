<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'
import ProjectRepositoryTitle from '@/features/projects/ProjectRepositoryTitle.vue'
import TechnicalProjectLayout from '@/features/projects/TechnicalProjectLayout.vue'

defineOptions({ name: 'WebUserInterfaceUnrealPresentation' })
defineProps<CustomPresentationProps>()

const presets = [45, 75, 100] as const
const status = {
  ready: 'Ready to send',
  request: 'Sending request',
  reply: 'Setting applied. Sending reply',
  complete: 'JavaScript received confirmation',
}
type Opacity = (typeof presets)[number]
const selected = ref<Opacity>(75)
const applied = ref<Opacity>(100)
const confirmed = ref<Opacity>()
const phase = ref<keyof typeof status>('ready')
const sending = computed(() => phase.value === 'request' || phase.value === 'reply')
const requestPacket = useTemplateRef<HTMLElement>('requestPacket')
const replyPacket = useTemplateRef<HTMLElement>('replyPacket')
let animation: Animation | undefined
let disposed = false

function encode(route: string, value: Opacity) {
  return JSON.stringify({ route, opacity: value / 100 })
}

async function transit(packet: HTMLElement | null, direction: PlaybackDirection) {
  if (!packet || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  animation = packet.animate(
    [
      { left: '0%', opacity: 1 },
      { left: 'calc(100% - var(--packet-size))', opacity: 1 },
    ],
    { duration: 620, easing: 'cubic-bezier(.44,.15,.4,1)', direction },
  )
  // Cancellation during route teardown is expected.
  await Promise.allSettled([animation.finished])
  animation = undefined
}

async function send() {
  if (sending.value) return
  const value = selected.value
  phase.value = 'request'
  await transit(requestPacket.value, 'normal')
  if (disposed) return

  applied.value = value
  phase.value = 'reply'
  await transit(replyPacket.value, 'reverse')
  if (disposed) return

  confirmed.value = value
  phase.value = 'complete'
}

onBeforeUnmount(() => {
  disposed = true
  animation?.cancel()
})
</script>

<template>
  <TechnicalProjectLayout class="webui">
    <header>
      <ProjectRepositoryTitle :project="project" />
      <p class="lede">
        Build interfaces with HTML, CSS and JavaScript. Display them in Unreal through Chromium and
        exchange application messages over a local WebSocket.
      </p>
      <p class="tags">Unreal Engine 5.7.4+ · CEF · Slate · WebSocket</p>
    </header>

    <section aria-labelledby="round-trip">
      <h2 id="round-trip">One click, two messages</h2>
      <p class="intro">
        Choose a HUD opacity and send it to Unreal. Follow the request, watch the HUD update, then
        see the reply return to JavaScript.
      </p>
      <div class="bridge">
        <div class="workbench">
          <article class="endpoint">
            <h3>Web frontend</h3>
            <p>JavaScript builds the request from a setting.</p>
            <div class="workspace">
              <strong id="opacity-label">HUD opacity</strong>
              <div class="controls" role="group" aria-labelledby="opacity-label">
                <button
                  v-for="value in presets"
                  :key="value"
                  type="button"
                  :aria-pressed="selected === value"
                  :disabled="sending"
                  @click="selected = value"
                >
                  {{ value }}%
                </button>
              </div>
              <button
                class="send"
                type="button"
                :aria-disabled="sending || undefined"
                @click="send"
              >
                <span>Send to Unreal</span
                ><svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M3 10h13m-5-5 5 5-5 5" />
                </svg>
              </button>
            </div>
          </article>
          <div class="channel">
            <h3>Local WebSocket</h3>
            <div class="flow">
              <strong>Request</strong
              ><span class="track" aria-hidden="true"
                ><span class="packet" ref="requestPacket"></span
              ></span>
            </div>
            <div class="flow inbound">
              <strong>Reply</strong
              ><span class="track" aria-hidden="true"
                ><span class="packet" ref="replyPacket"></span
              ></span>
            </div>
            <p class="channel-status" role="status">{{ status[phase] }}</p>
          </div>
          <article class="endpoint">
            <h3>Unreal</h3>
            <p>An application handler applies the setting.</p>
            <div class="workspace">
              <div
                class="scene"
                role="img"
                :style="{ '--hud-opacity': applied / 100 }"
                :aria-label="`Game HUD preview at ${applied} percent opacity`"
              >

                <div class="hud" aria-hidden="true">
                  <span>SHIELD</span><span class="crosshair"></span><span class="shield"></span>
                </div>
              </div>
              <div class="readback">
                <span>Applied opacity</span><output aria-live="off">{{ applied }}%</output>
              </div>
            </div>
          </article>
        </div>
        <div class="inspect">
          <div class="message">
            <p>JavaScript → Unreal</p>
            <pre>{{ encode('hud.setOpacity', selected) }}</pre>
          </div>
          <div class="message">
            <p>Unreal → JavaScript</p>
            <pre>{{
              sending
                ? 'Waiting for Unreal'
                : confirmed === undefined
                  ? 'Waiting for a request'
                  : encode('hud.opacityChanged', confirmed)
            }}</pre>
          </div>
        </div>
      </div>
      <p class="note">
        Browser simulation. The HUD routes and JSON payloads are examples for this demo.
      </p>
    </section>
    <section class="lower" aria-labelledby="frames-input">
      <h2 id="frames-input">How the interface appears in game</h2>
      <div class="paths">
        <article>
          <h3>Browser frames → Slate</h3>
          <p>
            An external CEF host renders the page off-screen. Unreal displays the browser surface in
            Slate using shared GPU textures.
          </p>
        </article>
        <article>
          <h3>Player input → Browser</h3>
          <p>
            Unreal forwards pointer and keyboard input to the browser session. The page handles
            those events as web UI.
          </p>
        </article>
      </div>
    </section>
  </TechnicalProjectLayout>
</template>

<style scoped src="./presentation.css"></style>

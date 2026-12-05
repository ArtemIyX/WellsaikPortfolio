<script setup lang="ts">
import { computed } from 'vue'
import type { CustomPresentationProps } from '@/domain/content/document-types'

defineOptions({ name: 'CryptoWalletPresentation' })

const props = defineProps<Pick<CustomPresentationProps, 'technologies'>>()
const stack = computed(() => props.technologies
  .filter(({ id }) => id !== 'dotnet')
  .map(({ label }) => label)
  .join(' · '))
</script>

<template>
  <section class="wallet-work" aria-labelledby="wallet-work-title">
    <h2 id="wallet-work-title">My work</h2>
    <p class="work-summary">I built one cross-platform app and owned its architecture, native integrations, and store delivery.</p>
    <div class="work-grid">
      <article>
        <h3>Live wallet activity</h3>
        <p>I connected typed REST and Web3 clients and used SignalR to stream balance and transaction updates.</p>
      </article>
      <article>
        <h3>Secure, responsive UI</h3>
        <p>I implemented certificate pinning and secure storage using Keychain and Android Keystore. List virtualization, incremental loading, and image caching kept long asset lists responsive.</p>
      </article>
      <article>
        <h3>iOS and Android delivery</h3>
        <p>I integrated native SDKs for push notifications, managed phased store releases, and monitored crashes and analytics with App Center and Firebase.</p>
      </article>
    </div>
    <p v-if="stack" class="wallet-stack"><strong>Technology</strong> {{ stack }}</p>
  </section>
</template>

<style scoped src="./presentation.css"></style>

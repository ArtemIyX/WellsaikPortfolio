<script setup lang="ts">
import { inject, useTemplateRef } from 'vue'
import { routerKey, type Router } from 'vue-router'
import type { MarkdownDocument } from '@/domain/content/document-types'
import { navigateMarkdownLink } from './markdown-navigation'
import { useMarkdownImages } from './useMarkdownImages'

const props = defineProps<{ document: MarkdownDocument; title?: string }>()
const router = inject<Router | null>(routerKey, null)
const prose = useTemplateRef<HTMLDivElement>('prose')
const { settleImageEvent } = useMarkdownImages(prose, () => props.document.html)
</script>

<template>
  <div class="markdown-document">
    <h2 v-if="title" class="markdown-title">{{ title }}</h2>
    <!-- This HTML comes from the build-time Markdown renderer and allowlist sanitizer. -->
    <!-- eslint-disable-next-line vue/no-v-html -->
    <div
      ref="prose"
      class="markdown-prose"
      v-html="document.html"
      @click="navigateMarkdownLink($event, router)"
      @load.capture="settleImageEvent"
      @error.capture="settleImageEvent"
    ></div>
  </div>
</template>

<style scoped src="./ProjectMarkdown.css"></style>

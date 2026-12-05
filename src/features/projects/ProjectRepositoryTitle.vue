<script setup lang="ts">
import { computed } from 'vue'
import type { Project } from '@/domain/content/schema'

const props = defineProps<{ project: Readonly<Pick<Project, 'title' | 'links'>> }>()
const repository = computed(() =>
  props.project.links?.find(({ url }) => {
    const { hostname, pathname } = new URL(url)
    return hostname === 'github.com' && /^\/[^/]+\/[^/]+\/?$/.test(pathname)
  }),
)
const titleParts = computed(() => {
  const title = props.project.title
  const lastWordStart = title.lastIndexOf(' ') + 1
  return { leading: title.slice(0, lastWordStart), lastWord: title.slice(lastWordStart) }
})
</script>

<template>
  <h1 tabindex="-1">
    <a
      v-if="repository"
      class="repository-title"
      :href="repository.url"
      target="_blank"
      rel="noopener noreferrer"
    >
      {{ titleParts.leading }}<span class="repository-tail">
        {{ titleParts.lastWord }}<span class="repository-mark" aria-hidden="true" />
      </span>
      <span class="visually-hidden"> on GitHub</span>
    </a>
    <template v-else>{{ project.title }}</template>
  </h1>
</template>

<style scoped>
.repository-title {
  color: var(--color-text);
  text-decoration: none;
}

.repository-tail {
  display: inline-block;
  white-space: nowrap;
}

.repository-mark {
  display: inline-block;
  inline-size: 0.43em;
  block-size: 0.43em;
  margin-inline-start: 0.19em;
  vertical-align: 0.12em;
  background: currentcolor;
  mask: url('../../assets/platforms/github.svg') center / contain no-repeat;
}

.repository-title:is(:hover, :focus-visible) {
  color: var(--color-accent);
}

@media (prefers-reduced-motion: no-preference) {
  .repository-title {
    transition: color var(--duration-normal) var(--easing-standard);
  }

  .repository-mark {
    transition: translate var(--duration-normal) var(--easing-standard);
  }

  .repository-title:is(:hover, :focus-visible) .repository-mark {
    translate: 0 -0.07em;
  }
}
</style>
